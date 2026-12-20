//! Stream capture: opens an embedded player's page in a hidden window, lets
//! the site's own player start, and returns the HLS playlist it loads. Used
//! for players that only expose an iframe (vidy, mov) — their playlist URL is
//! produced by their JavaScript, so it can only be observed, not computed.
//!
//! The page never gets IPC access: `capture.js` reports by navigating to a
//! sentinel URL, which `on_navigation` reads and blocks.
//!
//! Desktop only: mobile apps have a single window.

use serde::Serialize;
use tauri::{AppHandle, Url};

#[cfg(desktop)]
const SCRIPT: &str = include_str!("capture.js");
#[cfg(desktop)]
const LANGUAGE_SCRIPT: &str = include_str!("player_language.js");
const REPORT_HOST: &str = "capture.movyx.invalid";
/// Pages that may be opened for capture.
const ALLOWED_HOSTS: &[&str] = &["vidy.st", "www.vidy.st", "api.moviez.ac"];
#[cfg(desktop)]
const TIMEOUT: std::time::Duration = std::time::Duration::from_secs(40);

#[derive(Debug, Serialize, PartialEq)]
pub struct CapturedStream {
    pub url: String,
    /// The CDN refuses requests without it (403).
    pub referrer: String,
    /// vidy server it came from, which tells its language.
    pub server: Option<String>,
}

pub fn is_allowed_page(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| ALLOWED_HOSTS.contains(&h))
}

/// The playlist URL and server carried by a report navigation, if `url` is one.
pub fn parse_report(url: &Url) -> Option<(String, Option<String>)> {
    if url.host_str() != Some(REPORT_HOST) {
        return None;
    }
    let found = url.query_pairs().find(|(k, _)| k == "u")?.1.into_owned();
    let parsed = Url::parse(&found).ok()?;
    (parsed.scheme() == "https" && parsed.path().to_ascii_lowercase().ends_with(".m3u8")).then(|| {
        let server = url.query_pairs().find(|(k, v)| k == "s" && !v.is_empty()).map(|(_, v)| v.into_owned());
        (found, server)
    })
}

/// Navigations the hidden page may make: http(s) only (no `intent:`, `file:`…).
#[cfg_attr(not(desktop), allow(dead_code))]
fn may_navigate(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "http" | "about")
}

#[tauri::command]
pub async fn capture_stream(app: AppHandle, page_url: String) -> Result<CapturedStream, String> {
    let page = Url::parse(&page_url).map_err(|_| "adresse de lecteur invalide".to_string())?;
    if !is_allowed_page(&page) {
        return Err("ce lecteur ne peut pas être capturé".into());
    }

    #[cfg(desktop)]
    return capture_in_hidden_window(app, page).await;

    #[cfg(not(desktop))]
    {
        let _ = app;
        Err("la capture d'un lecteur intégré n'est disponible que sur ordinateur".into())
    }
}

#[cfg(desktop)]
async fn capture_in_hidden_window(app: AppHandle, page: Url) -> Result<CapturedStream, String> {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{Arc, Mutex};
    use tauri::webview::NewWindowResponse;
    use tauri::{WebviewUrl, WebviewWindowBuilder};
    use tokio::sync::oneshot;

    static NEXT: AtomicU64 = AtomicU64::new(1);

    let (tx, rx) = oneshot::channel::<(String, Option<String>)>();
    let tx = Arc::new(Mutex::new(Some(tx)));
    let label = format!("capture-{}", NEXT.fetch_add(1, Ordering::Relaxed));

    let window = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(page.clone()))
        .title("Movyx — capture")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .inner_size(640.0, 360.0)
        .initialization_script(LANGUAGE_SCRIPT)
        .initialization_script(SCRIPT)
        .on_navigation(move |url| {
            if let Some(found) = parse_report(url) {
                if let Some(tx) = tx.lock().ok().and_then(|mut t| t.take()) {
                    let _ = tx.send(found);
                }
                return false;
            }
            may_navigate(url)
        })
        // Players open ads in popups on click: never let them through.
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()
        .map_err(|e| format!("fenêtre de capture impossible à ouvrir : {e}"))?;

    let result = tokio::time::timeout(TIMEOUT, rx).await;
    let _ = window.destroy();

    match result {
        Ok(Ok((url, server))) => Ok(CapturedStream {
            url,
            server,
            referrer: format!("{}://{}/", page.scheme(), page.host_str().unwrap_or_default()),
        }),
        _ => Err("aucun flux vidéo détecté : le lecteur n'a pas démarré à temps".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn only_known_players_are_opened() {
        assert!(is_allowed_page(&url("https://www.vidy.st/tv/1399/2/3")));
        assert!(is_allowed_page(&url("https://vidy.st/movie/550")));
        assert!(is_allowed_page(&url("https://api.moviez.ac/serie/1396/1/1?lang=vf")));
        assert!(!is_allowed_page(&url("https://api.moviez.ac.evil.example/550")));
        assert!(!is_allowed_page(&url("http://www.vidy.st/movie/550")));
        assert!(!is_allowed_page(&url("https://vidy.st.evil.example/movie/550")));
        assert!(!is_allowed_page(&url("https://example.com/")));
    }

    #[test]
    fn reads_the_reported_playlist() {
        let playlist = "https://cdn.example/vd/x/index-s1080p.m3u8?s=tok";
        let report = Url::parse_with_params("https://capture.movyx.invalid/", &[("u", playlist)]).unwrap();
        assert_eq!(parse_report(&report), Some((playlist.to_string(), None)));
        let report = Url::parse_with_params("https://capture.movyx.invalid/", &[("u", playlist), ("s", "paris")]).unwrap();
        assert_eq!(parse_report(&report), Some((playlist.to_string(), Some("paris".into()))));
    }

    #[test]
    fn ignores_other_navigations_and_bad_reports() {
        assert_eq!(parse_report(&url("https://www.vidy.st/movie/550?u=https://a/b.m3u8")), None);
        assert_eq!(parse_report(&url("https://capture.movyx.invalid/?u=file:///etc/passwd")), None);
        assert_eq!(parse_report(&url("https://capture.movyx.invalid/?u=https://a/b.mp4")), None);
        assert_eq!(parse_report(&url("https://capture.movyx.invalid/")), None);
    }

    #[test]
    fn blocks_odd_schemes() {
        assert!(may_navigate(&url("https://ads.example/")));
        assert!(!may_navigate(&url("intent://x#Intent;end")));
        assert!(!may_navigate(&url("file:///etc/passwd")));
    }
}
