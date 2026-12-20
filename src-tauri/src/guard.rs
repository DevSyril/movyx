//! Keeps the app window on the app. Embedded players try to send the
//! user to ad pages: by redirecting the whole app, by opening popups (which
//! Android WebView turns into a redirect of the app), or by navigating their
//! own frame. Only the app, the players' own pages and technical frames load.

use tauri::Url;

/// Hosts of the embedded players, and their subdomains. A player missing here
/// shows as a blank frame: keep in step with HOSTER_ORDER in frenchStream.ts
/// and the hosts of player_progress.js.
const PLAYER_HOSTS: &[&str] = &[
    "vidy.st",
    // french-stream.net: vidzy, mov, uqload.
    "vidzy.org",
    "moviez.ac",
    "uqload.vc",
    // anime-sama.tv: VOE (plusieurs domaines).
    "voe.sx",
    // anime-sama.tv: Earnvids / Sendvid (domaines à confirmer selon les captures réelles).
    // "earnvids.co",
    // "sendvid.com",
    // french-stream.net: dood, which goes through these three in turn.
    "trakx.lol",
    "doply.net",
    "playmogo.com",
];

pub fn is_allowed_navigation(url: &Url) -> bool {
    match url.scheme() {
        // Technical frames: blank pages, inline documents (players probe sandboxes with them).
        "about" | "data" | "blob" => true,
        // The app itself: bundled pages and local media.
        "tauri" | "asset" | "movyx-media" => true,
        "http" | "https" => {
            let Some(host) = url.host_str() else { return false };
            // App origin on Windows/Android (http://tauri.localhost), and the dev server.
            if host == "tauri.localhost" || host.ends_with(".localhost") || host == "localhost" || host == "127.0.0.1" {
                return true;
            }
            PLAYER_HOSTS.iter().any(|p| host == *p || host.ends_with(&format!(".{p}")))
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(s: &str) -> bool {
        is_allowed_navigation(&Url::parse(s).unwrap())
    }

    #[test]
    fn the_app_and_its_player_load() {
        assert!(ok("tauri://localhost/index.html"));
        assert!(ok("http://tauri.localhost/#/title/tmdb/movie/550"));
        assert!(ok("http://movyx-media.localhost/3/film.m3u8"));
        assert!(ok("http://localhost:1420/"));
        assert!(ok("https://www.vidy.st/tv/1399/2/3"));
        assert!(ok("https://vidy.st/movie/550"));
        assert!(ok("about:blank"));
        assert!(ok("data:application/pdf;base64,aG1t"));
    }

    #[test]
    fn french_stream_players_load() {
        assert!(ok("https://vidzy.org/embed-a.html?autoplay=1"));
        assert!(ok("https://api.moviez.ac/27205?autoplay=1"));
        assert!(ok("https://uqload.vc/embed-a.html"));
        // dood: trakx.lol redirects to doply.net, then to playmogo.com.
        assert!(ok("https://trakx.lol/tokyo/newPlayer.php?id=a"));
        assert!(ok("https://doply.net/e/a"));
        assert!(ok("https://playmogo.com/e/a"));
    }

    #[test]
    fn ads_and_other_sites_are_blocked() {
        assert!(!ok("https://1xbet.example/promo"));
        assert!(!ok("https://redirect.ads.example/?to=x"));
        assert!(!ok("https://vidy.st.evil.example/"));
        assert!(!ok("https://notvidy.st/"));
        assert!(!ok("https://uqload.vc.evil.example/"));
        assert!(!ok("http://click-v4.plarclck.com/click?i=a"));
        assert!(!ok("intent://scan/#Intent;scheme=market;end"));
        assert!(!ok("market://details?id=com.example"));
        assert!(!ok("file:///etc/passwd"));
    }
}
