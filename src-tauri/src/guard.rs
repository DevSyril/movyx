//! Keeps the app window on the app. Embedded players (vidy) try to send the
//! user to ad pages: by redirecting the whole app, by opening popups (which
//! Android WebView turns into a redirect of the app), or by navigating their
//! own frame. Only the app, the players' own pages and technical frames load.

use tauri::Url;

/// Hosts of the embedded players, and their subdomains.
const PLAYER_HOSTS: &[&str] = &["vidy.st"];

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
    fn ads_and_other_sites_are_blocked() {
        assert!(!ok("https://1xbet.example/promo"));
        assert!(!ok("https://redirect.ads.example/?to=x"));
        assert!(!ok("https://vidy.st.evil.example/"));
        assert!(!ok("https://notvidy.st/"));
        assert!(!ok("intent://scan/#Intent;scheme=market;end"));
        assert!(!ok("market://details?id=com.example"));
        assert!(!ok("file:///etc/passwd"));
    }
}
