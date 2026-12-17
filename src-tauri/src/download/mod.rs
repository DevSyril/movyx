pub mod manager;
pub mod progress;
pub use manager::DownloadManager;
pub use progress::{Download, DownloadId, DownloadStatus, ProgressEvent};

use sqlx::SqlitePool;
use tauri::{AppHandle, State, Wry};

pub type ConcreteDownloadManager = DownloadManager<Wry>;

#[derive(Clone)]
pub struct DownloadState<M = ConcreteDownloadManager>(pub Arc<M>);

pub type ConcreteDownloadState = DownloadState;

use std::sync::Arc;

#[tauri::command]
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
    state: State<'_, ConcreteDownloadState>,
) -> Result<DownloadId, String> {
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

    state.0.start(url, std::path::PathBuf::from(dest), headers, referrer, source, kind, media_id, title, quality)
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