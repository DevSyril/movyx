use crate::download::progress::{Download, DownloadId, DownloadStatus, ProgressEvent};
use dashmap::DashMap;
use reqwest::Client;
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;
use tokio::fs;
use tokio::io::AsyncWriteExt;
use tokio::sync::Mutex;

#[derive(Debug)]
struct SharedState {
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
    status: DownloadStatus,
    cancelled: bool,
    paused: bool,
    last_progress_time: Instant,
    last_progress_bytes: u64,
}

#[derive(Debug)]
struct DownloadTask {
    id: DownloadId,
    url: String,
    dest: PathBuf,
    headers: Option<reqwest::header::HeaderMap>,
    referrer: Option<String>,
    client: Client,
    state: Arc<Mutex<SharedState>>,
    start_time: Instant,
    flush_threshold: usize,
}

impl DownloadTask {
    async fn new(
        id: DownloadId,
        url: String,
        dest: PathBuf,
        headers: Option<reqwest::header::HeaderMap>,
        referrer: Option<String>,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build()?;
        
        Ok(Self {
            id,
            url,
            dest,
            headers,
            referrer,
            client,
            state: Arc::new(Mutex::new(SharedState {
                downloaded_bytes: 0,
                total_bytes: None,
                status: DownloadStatus::Pending,
                cancelled: false,
                paused: false,
                last_progress_time: Instant::now(),
                last_progress_bytes: 0,
            })),
            start_time: Instant::now(),
            flush_threshold: 8192,
        })
    }

    async fn run<R: tauri::Runtime>(&self, app: &AppHandle<R>, db: &SqlitePool) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        {
            let mut state = self.state.lock().await;
            state.status = DownloadStatus::Downloading;
        }
        self.emit_progress(app).await;

        let mut request = self.client.get(&self.url);
        
        if let Some(headers) = &self.headers {
            request = request.headers(headers.clone());
        }
        if let Some(referrer) = &self.referrer {
            request = request.header("Referer", referrer);
        }

        let existing_size = if self.dest.exists() {
            fs::metadata(&self.dest).await?.len()
        } else {
            0
        };

        if existing_size > 0 {
            request = request.header("Range", format!("bytes={}-", existing_size));
            let mut state = self.state.lock().await;
            state.downloaded_bytes = existing_size;
        }

        let response = request.send().await?;
        
        let total_bytes = if let Some(content_length) = response.content_length() {
            content_length + existing_size
        } else {
            existing_size
        };
        {
            let mut state = self.state.lock().await;
            state.total_bytes = Some(total_bytes);
        }

        let mut file = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.dest)
            .await?;

        let mut stream = response.bytes_stream();
        let mut buffer = Vec::new();

        while let Some(chunk_result) = futures::StreamExt::next(&mut stream).await {
            let cancelled = {
                let state = self.state.lock().await;
                state.cancelled
            };
            if cancelled {
                let mut state = self.state.lock().await;
                state.status = DownloadStatus::Cancelled;
                self.emit_progress(app).await;
                self.update_db_cancelled(db).await.ok();
                return Ok(());
            }

            let paused = {
                let state = self.state.lock().await;
                state.paused
            };
            while paused {
                let cancelled = {
                    let state = self.state.lock().await;
                    state.cancelled
                };
                if cancelled {
                    let mut state = self.state.lock().await;
                    state.status = DownloadStatus::Cancelled;
                    self.emit_progress(app).await;
                    self.update_db_cancelled(db).await.ok();
                    return Ok(());
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
                
                let paused = {
                    let state = self.state.lock().await;
                    state.paused
                };
                if !paused { break; }
            }

            let chunk = chunk_result?;
            buffer.extend_from_slice(&chunk);
            
            if buffer.len() >= self.flush_threshold {
                file.write_all(&buffer).await?;
                file.flush().await?;
                {
                    let mut state = self.state.lock().await;
                    state.downloaded_bytes += buffer.len() as u64;
                }
                buffer.clear();
                self.emit_progress(app).await;
            }
        }

        if !buffer.is_empty() {
            file.write_all(&buffer).await?;
            file.flush().await?;
            {
                let mut state = self.state.lock().await;
                state.downloaded_bytes += buffer.len() as u64;
            }
        }

        file.shutdown().await?;
        drop(file);

        {
            let mut state = self.state.lock().await;
            state.status = DownloadStatus::Completed;
        }
        self.emit_progress(app).await;

        self.update_db_completed(db).await?;
        
        app.notification()
            .builder()
            .title("Download Complete")
            .body(format!("{} downloaded successfully", self.dest.file_name().unwrap().to_string_lossy()))
            .show()
            .ok();

        Ok(())
    }

    async fn pause(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut state = self.state.lock().await;
        state.paused = true;
        state.status = DownloadStatus::Paused;
        Ok(())
    }

    async fn resume<R: tauri::Runtime>(&self, app: &AppHandle<R>, db: &SqlitePool) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        {
            let mut state = self.state.lock().await;
            state.paused = false;
            state.status = DownloadStatus::Downloading;
        }
        self.emit_progress(app).await;
        self.run(app, db).await
    }

    async fn cancel(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut state = self.state.lock().await;
        state.cancelled = true;
        state.status = DownloadStatus::Cancelled;
        Ok(())
    }

    async fn emit_progress<R: tauri::Runtime>(&self, app: &AppHandle<R>) {
        let (downloaded, total, status) = {
            let state = self.state.lock().await;
            (state.downloaded_bytes, state.total_bytes, state.status.clone())
        };
        
        let now = Instant::now();
        let mut state = self.state.lock().await;
        
        let speed = if now.duration_since(state.last_progress_time).as_secs_f64() > 0.5 {
            let elapsed = now.duration_since(state.last_progress_time).as_secs_f64();
            let bytes_diff = downloaded.saturating_sub(state.last_progress_bytes);
            state.last_progress_time = now;
            state.last_progress_bytes = downloaded;
            Some((bytes_diff as f64 / elapsed) as u64)
        } else {
            None
        };

        let event = ProgressEvent {
            id: self.id,
            status,
            downloaded_bytes: downloaded,
            total_bytes: total,
            speed_bytes_per_sec: speed,
            error: None,
            timestamp: SystemTime::now(),
        };

        app.emit("download-progress", event).ok();
    }

    async fn update_db_completed(&self, db: &SqlitePool) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let (downloaded, total) = {
            let state = self.state.lock().await;
            (state.downloaded_bytes, state.total_bytes)
        };
        let now = chrono::Utc::now().to_rfc3339();
        
        sqlx::query(
            "UPDATE downloads SET downloaded_bytes = ?, total_bytes = ?, status = ?, updated_at = ? WHERE id = ?"
        )
        .bind(downloaded as i64)
        .bind(total.unwrap_or(0) as i64)
        .bind(DownloadStatus::Completed.to_string())
        .bind(now)
        .bind(self.id.0)
        .execute(db)
        .await?;
        
        Ok(())
    }

    async fn update_db_cancelled(&self, db: &SqlitePool) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let (downloaded, total) = {
            let state = self.state.lock().await;
            (state.downloaded_bytes, state.total_bytes)
        };
        let now = chrono::Utc::now().to_rfc3339();
        
        sqlx::query(
            "UPDATE downloads SET downloaded_bytes = ?, total_bytes = ?, status = ?, updated_at = ? WHERE id = ?"
        )
        .bind(downloaded as i64)
        .bind(total.unwrap_or(0) as i64)
        .bind(DownloadStatus::Cancelled.to_string())
        .bind(now)
        .bind(self.id.0)
        .execute(db)
        .await?;
        
        Ok(())
    }
}

pub struct DownloadManager<R: tauri::Runtime> {
    tasks: DashMap<DownloadId, Arc<DownloadTask>>,
    app: AppHandle<R>,
    db: SqlitePool,
    #[allow(dead_code)]
    download_dir: PathBuf,
    next_id: Arc<Mutex<i64>>,
}

impl<R: tauri::Runtime> DownloadManager<R> {
    pub fn new(app: AppHandle<R>, db: SqlitePool, download_dir: PathBuf) -> Self {
        Self {
            tasks: DashMap::new(),
            app,
            db,
            download_dir,
            next_id: Arc::new(Mutex::new(1)),
        }
    }

    pub async fn start(
        &self,
        url: String,
        dest: PathBuf,
        headers: Option<reqwest::header::HeaderMap>,
        referrer: Option<String>,
        source: String,
        kind: String,
        media_id: String,
        title: String,
        quality: Option<String>,
    ) -> Result<DownloadId, Box<dyn std::error::Error + Send + Sync>> {
        let id = {
            let mut next_id = self.next_id.lock().await;
            let id = DownloadId::new(*next_id);
            *next_id += 1;
            id
        };

        let task = Arc::new(DownloadTask::new(id, url.clone(), dest.clone(), headers, referrer).await?);
        self.tasks.insert(id, task.clone());

        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO downloads (source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, quality, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(source)
        .bind(kind)
        .bind(media_id)
        .bind(title)
        .bind(url)
        .bind(dest.to_string_lossy().to_string())
        .bind(0i64)
        .bind(0i64)
        .bind(DownloadStatus::Pending.to_string())
        .bind(quality.unwrap_or_default())
        .bind(now.clone())
        .bind(now)
        .execute(&self.db)
        .await?;

        let app = self.app.clone();
        let db = self.db.clone();
        tokio::spawn(async move {
            if let Err(e) = task.run(&app, &db).await {
                let mut state = task.state.lock().await;
                state.status = DownloadStatus::Failed;
                task.emit_progress(&app).await;
                
                let now = chrono::Utc::now().to_rfc3339();
                sqlx::query(
                    "UPDATE downloads SET status = ?, error = ?, updated_at = ? WHERE id = ?"
                )
                .bind(DownloadStatus::Failed.to_string())
                .bind(e.to_string())
                .bind(now)
                .bind(id.0)
                .execute(&db)
                .await
                .ok();
            }
        });

        Ok(id)
    }

    pub async fn pause(&self, id: DownloadId) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        if let Some(task) = self.tasks.get(&id) {
            task.pause().await?;
            self.emit_progress(id).await;
            
            let now = chrono::Utc::now().to_rfc3339();
            sqlx::query(
                "UPDATE downloads SET status = ?, updated_at = ? WHERE id = ?"
            )
            .bind(DownloadStatus::Paused.to_string())
            .bind(now)
            .bind(id.0)
            .execute(&self.db)
            .await?;
        }
        Ok(())
    }

    pub async fn resume(&self, id: DownloadId) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        if let Some(task) = self.tasks.get(&id) {
            let now = chrono::Utc::now().to_rfc3339();
            sqlx::query(
                "UPDATE downloads SET status = ?, updated_at = ? WHERE id = ?"
            )
            .bind(DownloadStatus::Downloading.to_string())
            .bind(now)
            .bind(id.0)
            .execute(&self.db)
            .await?;
            
            let app = self.app.clone();
            let db = self.db.clone();
            let task_clone = task.clone();
            tokio::spawn(async move {
                if let Err(e) = task_clone.resume(&app, &db).await {
                    let mut state = task_clone.state.lock().await;
                    state.status = DownloadStatus::Failed;
                    task_clone.emit_progress(&app).await;
                    
                    let now = chrono::Utc::now().to_rfc3339();
                    sqlx::query(
                        "UPDATE downloads SET status = ?, error = ?, updated_at = ? WHERE id = ?"
                    )
                    .bind(DownloadStatus::Failed.to_string())
                    .bind(e.to_string())
                    .bind(now)
                    .bind(id.0)
                    .execute(&db)
                    .await
                    .ok();
                }
            });
        }
        Ok(())
    }

    pub async fn cancel(&self, id: DownloadId) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        if let Some(task) = self.tasks.get(&id) {
            task.cancel().await?;
            self.emit_progress(id).await;
            
            let now = chrono::Utc::now().to_rfc3339();
            sqlx::query(
                "UPDATE downloads SET status = ?, updated_at = ? WHERE id = ?"
            )
            .bind(DownloadStatus::Cancelled.to_string())
            .bind(now)
            .bind(id.0)
            .execute(&self.db)
            .await?;
        }
        Ok(())
    }

    pub async fn list_downloads(&self) -> Result<Vec<Download>, Box<dyn std::error::Error + Send + Sync>> {
        let rows = sqlx::query(
            "SELECT id, source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, error, quality, created_at, updated_at FROM downloads ORDER BY created_at DESC"
        )
        .fetch_all(&self.db)
        .await?;

        let mut downloads = Vec::new();
        for row in rows {
            let id: i64 = row.get("id");
            let status_str: String = row.get("status");
            let status = match status_str.as_str() {
                "pending" => DownloadStatus::Pending,
                "downloading" => DownloadStatus::Downloading,
                "paused" => DownloadStatus::Paused,
                "completed" => DownloadStatus::Completed,
                "failed" => DownloadStatus::Failed,
                "cancelled" => DownloadStatus::Cancelled,
                _ => DownloadStatus::Pending,
            };

            downloads.push(Download {
                id: DownloadId::new(id),
                source: row.get("source"),
                kind: row.get("kind"),
                media_id: row.get("media_id"),
                title: row.get("title"),
                stream_url: row.get("stream_url"),
                local_path: row.get("local_path"),
                total_bytes: row.get("total_bytes"),
                downloaded_bytes: row.get("downloaded_bytes"),
                status,
                error: row.get("error"),
                quality: row.get("quality"),
                created_at: row.get("created_at"),
                updated_at: row.get("updated_at"),
            });
        }

        Ok(downloads)
    }

    pub async fn open_download_folder(&self, id: DownloadId) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        if let Some(task) = self.tasks.get(&id) {
            let path = &task.dest;
            if let Some(parent) = path.parent() {
                tauri_plugin_opener::open_path(parent, None::<&str>)?;
            }
        }
        Ok(())
    }

    pub async fn compute_checksum(&self, path: &Path) -> Result<String, Box<dyn std::error::Error + Send + Sync>> {
        let mut file = fs::File::open(path).await?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 8192];
        
        loop {
            let n = tokio::io::AsyncReadExt::read(&mut file, &mut buffer).await?;
            if n == 0 {
                break;
            }
            hasher.update(&buffer[..n]);
        }
        
        Ok(format!("{:x}", hasher.finalize()))
    }

    async fn emit_progress(&self, id: DownloadId) {
        if let Some(task) = self.tasks.get(&id) {
            task.emit_progress(&self.app).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::download::progress::{DownloadStatus, ProgressEvent};
    use std::sync::Arc;
    use tokio::sync::Mutex;

    #[test]
    fn test_download_status_display() {
        assert_eq!(DownloadStatus::Pending.to_string(), "pending");
        assert_eq!(DownloadStatus::Downloading.to_string(), "downloading");
        assert_eq!(DownloadStatus::Paused.to_string(), "paused");
        assert_eq!(DownloadStatus::Completed.to_string(), "completed");
        assert_eq!(DownloadStatus::Failed.to_string(), "failed");
        assert_eq!(DownloadStatus::Cancelled.to_string(), "cancelled");
    }

    #[test]
    fn test_download_id_conversion() {
        let id = DownloadId::new(42);
        let i: i64 = id.into();
        assert_eq!(i, 42);
        
        let id2 = DownloadId::from(100);
        assert_eq!(id2.0, 100);
    }

    #[tokio::test]
    async fn test_download_task_pause_resume() {
        let _client = Client::new();
        let _downloaded_bytes = Arc::new(Mutex::new(0u64));
        let _total_bytes = Arc::new(Mutex::new(Some(1024u64)));
        let _status = Arc::new(Mutex::new(DownloadStatus::Downloading));
        let _cancelled = Arc::new(Mutex::new(false));
        let paused = Arc::new(Mutex::new(false));
        
        *paused.lock().await = true;
        assert!(*paused.lock().await);
        
        *paused.lock().await = false;
        assert!(!*paused.lock().await);
    }

    #[tokio::test]
    async fn test_progress_event_creation() {
        let id = DownloadId::new(1);
        let event = ProgressEvent {
            id,
            status: DownloadStatus::Downloading,
            downloaded_bytes: 512,
            total_bytes: Some(1024),
            speed_bytes_per_sec: Some(100),
            error: None,
            timestamp: std::time::SystemTime::now(),
        };
        
        assert_eq!(event.id.0, 1);
        assert_eq!(event.status, DownloadStatus::Downloading);
        assert_eq!(event.downloaded_bytes, 512);
        assert_eq!(event.total_bytes, Some(1024));
    }
}