pub mod hls;
pub mod manager;
pub mod media_protocol;
pub mod progress;
pub use manager::DownloadManager;
pub use progress::{Download, DownloadFormat, DownloadId, DownloadStatus, ProgressEvent};

use sqlx::SqlitePool;
use tauri::{AppHandle, State, Wry};

pub type ConcreteDownloadManager = DownloadManager<Wry>;

#[derive(Clone)]
pub struct DownloadState<M = ConcreteDownloadManager>(pub Arc<M>);

pub type ConcreteDownloadState = DownloadState;

use std::sync::Arc;

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn download_media(
    url: String,
    dest: String,
    headers: Option<serde_json::Value>,
    referrer: Option<String>,
    source: String,
    kind: String,
    media_id: String,
    title: String,
    quality: Option<String>,
    format: Option<String>,
    season: Option<i64>,
    episode: Option<i64>,
    max_height: Option<u32>,
    folder: Option<String>,
    state: State<'_, ConcreteDownloadState>,
) -> Result<DownloadId, String> {
    // HLS when the caller says so, or when the URL plainly is a playlist.
    let is_hls = format.as_deref() == Some("hls")
        || reqwest::Url::parse(&url).map(|u| u.path().ends_with(".m3u8")).unwrap_or(false);
    let format = if is_hls { DownloadFormat::Hls } else { DownloadFormat::File };
    let headers = headers.map(|h| {
        let mut header_map = reqwest::header::HeaderMap::new();
        if let Some(obj) = h.as_object() {
            for (k, v) in obj {
                if let Some(s) = v.as_str() {
                    let name = k.parse::<reqwest::header::HeaderName>()
                        .map_err(|e| format!("Invalid header name '{}': {}", k, e))?;
                    let value = s.parse::<reqwest::header::HeaderValue>()
                        .map_err(|e| format!("Invalid header value for '{}': {}", k, e))?;
                    header_map.insert(name, value);
                } else {
                    return Err(format!("Header value for '{}' must be a string", k));
                }
            }
        }
        Ok::<_, String>(header_map)
    }).transpose()?;

    // A folder set once for all: only the name of `dest` is used, and no file is overwritten.
    let dest = std::path::PathBuf::from(dest);
    let dest = match folder {
        Some(folder) => {
            let folder = std::path::PathBuf::from(folder);
            if !folder.is_absolute() || !folder.is_dir() {
                return Err(format!("le dossier « {} » est introuvable ; choisis-en un autre dans Téléchargements", folder.display()));
            }
            manager::unique_dest(&folder, &dest)
        }
        None => dest,
    };

    state.0.start(url, dest, format, headers, referrer, source, kind, media_id, title, quality, season, episode, max_height)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pause_download(
    id: DownloadId,
    state: State<'_, ConcreteDownloadState>,
) -> Result<(), String> {
    state.0.pause(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn resume_download(
    id: DownloadId,
    state: State<'_, ConcreteDownloadState>,
) -> Result<(), String> {
    state.0.resume(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cancel_download(
    id: DownloadId,
    state: State<'_, ConcreteDownloadState>,
) -> Result<(), String> {
    state.0.cancel(id).await.map_err(|e| e.to_string())
}

/// Returns the deleted download's media as `[kind, media_id]`, if it existed.
#[tauri::command]
pub async fn delete_download(
    id: DownloadId,
    state: State<'_, ConcreteDownloadState>,
) -> Result<Option<(String, String)>, String> {
    state.0.delete(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_downloads(
    state: State<'_, ConcreteDownloadState>,
) -> Result<Vec<Download>, String> {
    state.0.list_downloads().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_download_folder(
    id: DownloadId,
    state: State<'_, ConcreteDownloadState>,
) -> Result<(), String> {
    state.0.open_download_folder(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn compute_checksum(
    path: String,
    state: State<'_, ConcreteDownloadState>,
) -> Result<String, String> {
    state.0.compute_checksum(std::path::Path::new(&path)).await.map_err(|e| e.to_string())
}

pub fn init_download_manager(app: AppHandle, db: SqlitePool, download_dir: std::path::PathBuf) -> ConcreteDownloadState {
    DownloadState(Arc::new(ConcreteDownloadManager::new(app, db, download_dir)))
}

pub fn init_download_manager_test<R: tauri::Runtime>(app: AppHandle<R>, db: SqlitePool, download_dir: std::path::PathBuf) -> DownloadState<DownloadManager<R>> {
    DownloadState(Arc::new(DownloadManager::new(app, db, download_dir)))
}