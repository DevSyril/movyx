pub mod manager;
pub mod progress;

use crate::download::manager::DownloadManager;
use crate::download::progress::{Download, DownloadId};
use sqlx::SqlitePool;
use tauri::{AppHandle, State};

#[derive(Clone)]
pub struct DownloadState(pub Arc<DownloadManager>);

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
    state: State<'_, DownloadState>,
) -> Result<DownloadId, String> {
    let headers = headers.map(|h| {
        let mut header_map = reqwest::header::HeaderMap::new();
        if let Some(obj) = h.as_object() {
            for (k, v) in obj {
                if let Some(s) = v.as_str() {
                    if let (Ok(name), Ok(value)) = (k.parse::<reqwest::header::HeaderName>(), s.parse::<reqwest::header::HeaderValue>()) {
                        header_map.insert(name, value);
                    }
                }
            }
        }
        header_map
    });

    state.0.start(url, std::path::PathBuf::from(dest), headers, referrer, source, kind, media_id, title, quality)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pause_download(
    id: DownloadId,
    state: State<'_, DownloadState>,
) -> Result<(), String> {
    state.0.pause(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn resume_download(
    id: DownloadId,
    state: State<'_, DownloadState>,
) -> Result<(), String> {
    state.0.resume(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cancel_download(
    id: DownloadId,
    state: State<'_, DownloadState>,
) -> Result<(), String> {
    state.0.cancel(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_downloads(
    state: State<'_, DownloadState>,
) -> Result<Vec<Download>, String> {
    state.0.list_downloads().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_download_folder(
    id: DownloadId,
    state: State<'_, DownloadState>,
) -> Result<(), String> {
    state.0.open_download_folder(id).await.map_err(|e| e.to_string())
}

pub fn init_download_manager(app: AppHandle, db: SqlitePool, download_dir: std::path::PathBuf) -> DownloadState {
    DownloadState(Arc::new(DownloadManager::new(app, db, download_dir)))
}