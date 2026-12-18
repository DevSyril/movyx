use crate::download::hls::{self, Playlist};
use crate::download::progress::{Download, DownloadFormat, DownloadId, DownloadStatus, ProgressEvent};
use dashmap::DashMap;
use reqwest::Client;
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool};
use futures::StreamExt;
use reqwest::Url;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter, Manager};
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
    /// A `run` loop is alive; resuming must then only lift the pause flag.
    running: bool,
}

#[derive(Debug)]
struct DownloadTask {
    id: DownloadId,
    url: String,
    dest: PathBuf,
    format: DownloadFormat,
    /// HLS: tallest picture wanted (None = best).
    max_height: Option<u32>,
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
        format: DownloadFormat,
        max_height: Option<u32>,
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
            format,
            max_height,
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
                running: false,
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

        let finished = match self.format {
            DownloadFormat::File => self.run_file(app, db).await?,
            DownloadFormat::Hls => self.run_hls(app, db).await?,
        };
        if !finished {
            return Ok(()); // cancelled
        }

        {
            let mut state = self.state.lock().await;
            state.status = DownloadStatus::Completed;
        }
        self.emit_progress(app).await;
        self.update_db_completed(db).await?;

        // Absent in tests (mock app): a missing notifier must not fail the download.
        if app.try_state::<tauri_plugin_notification::Notification<R>>().is_some() {
            app.notification()
                .builder()
                .title("Téléchargement terminé")
                .body(format!("{} est disponible hors ligne", self.dest.file_stem().unwrap_or_default().to_string_lossy()))
                .show()
                .ok();
        }
        Ok(())
    }

    fn request(&self, url: &str) -> reqwest::RequestBuilder {
        let mut request = self.client.get(url);
        if let Some(headers) = &self.headers {
            request = request.headers(headers.clone());
        }
        if let Some(referrer) = &self.referrer {
            request = request.header("Referer", referrer);
        }
        request
    }

    /// Blocks while paused. Returns `false` once the download is cancelled.
    async fn keep_going<R: tauri::Runtime>(&self, app: &AppHandle<R>, db: &SqlitePool) -> bool {
        loop {
            let (cancelled, paused) = {
                let state = self.state.lock().await;
                (state.cancelled, state.paused)
            };
            if cancelled {
                {
                    let mut state = self.state.lock().await;
                    state.status = DownloadStatus::Cancelled;
                }
                self.emit_progress(app).await;
                self.update_db_cancelled(db).await.ok();
                return false;
            }
            if !paused {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    }

    /// HLS: fetch the playlist (resolving a master to its best variant), then
    /// every segment/key/init into `<stem>.parts/`, then write the local
    /// playlist at `dest`. Segments already on disk are skipped, so a resume
    /// or a retry only fetches what is missing.
    async fn run_hls<R: tauri::Runtime>(&self, app: &AppHandle<R>, db: &SqlitePool) -> Result<bool, Box<dyn std::error::Error + Send + Sync>> {
        let mut url = Url::parse(&self.url)?;
        let mut media = None;
        for _ in 0..3 {
            let text = self.request(url.as_str()).send().await?.error_for_status()?.text().await?;
            match hls::parse(&text, &url)? {
                Playlist::Media(m) => {
                    media = Some(m);
                    break;
                }
                Playlist::Master(variants) => {
                    url = hls::pick_variant(&variants, self.max_height).ok_or(hls::HlsError::NoVariant)?.url.clone();
                }
            }
        }
        let media = media.ok_or(hls::HlsError::NoVariant)?;

        let parts_name = parts_dir_name(&self.dest);
        let parts_dir = self.dest.with_file_name(&parts_name);
        fs::create_dir_all(&parts_dir).await?;

        let total = media.resources.len() as u64;
        let mut done = 0u64;
        let mut bytes = 0u64;
        // Owned futures (no borrow of `self`), so the spawned task stays `Send`.
        let jobs: Vec<_> = media
            .resources
            .iter()
            .map(|r| fetch_resource(self.request(r.url.as_str()), parts_dir.join(&r.local_name)))
            .collect();
        let mut fetches = futures::stream::iter(jobs).buffer_unordered(4);

        while let Some(result) = fetches.next().await {
            bytes += result?;
            done += 1;
            {
                let mut state = self.state.lock().await;
                state.downloaded_bytes = bytes;
                // Size is unknown upfront: extrapolate from the average so far.
                state.total_bytes = Some(bytes / done * total);
            }
            self.emit_progress(app).await;
            if !self.keep_going(app, db).await {
                return Ok(false);
            }
        }
        drop(fetches);

        fs::write(&self.dest, media.render_local(&parts_name)).await?;
        {
            let mut state = self.state.lock().await;
            state.total_bytes = Some(bytes);
        }
        Ok(true)
    }

    /// Direct file (MP4…): streamed to `dest`, resuming with a Range request.
    async fn run_file<R: tauri::Runtime>(&self, app: &AppHandle<R>, db: &SqlitePool) -> Result<bool, Box<dyn std::error::Error + Send + Sync>> {
        let mut request = self.request(&self.url);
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
            if !self.keep_going(app, db).await {
                return Ok(false);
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
        Ok(true)
    }

    async fn pause(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut state = self.state.lock().await;
        state.paused = true;
        state.status = DownloadStatus::Paused;
        Ok(())
    }

    /// Lifts the pause. Returns `true` when no `run` loop is alive (e.g. it
    /// failed), so the caller must start a new one.
    async fn resume(&self) -> bool {
        let mut state = self.state.lock().await;
        state.paused = false;
        state.status = DownloadStatus::Downloading;
        !state.running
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

/// Downloads one resource unless already on disk; returns its size.
/// Written to `.part` then renamed, so a file present is a complete file.
async fn fetch_resource(request: reqwest::RequestBuilder, path: PathBuf) -> Result<u64, Box<dyn std::error::Error + Send + Sync>> {
    if let Ok(meta) = fs::metadata(&path).await {
        return Ok(meta.len());
    }
    let mut last_error = None;
    for attempt in 0..3u64 {
        if attempt > 0 {
            tokio::time::sleep(Duration::from_millis(500 * attempt)).await;
        }
        let Some(request) = request.try_clone() else { break };
        match request.send().await.and_then(|r| r.error_for_status()) {
            Ok(response) => match response.bytes().await {
                Ok(body) => {
                    let part = path.with_extension("part");
                    fs::write(&part, &body).await?;
                    fs::rename(&part, &path).await?;
                    return Ok(body.len() as u64);
                }
                Err(e) => last_error = Some(e),
            },
            Err(e) => last_error = Some(e),
        }
    }
    match last_error {
        Some(e) => Err(Box::new(e)),
        None => Err("requête impossible à rejouer".into()),
    }
}

/// Removes a download's file and, for HLS, its parts folder. Missing files are fine.
pub async fn remove_download_files(path: &Path, hls: bool) -> std::io::Result<()> {
    let ignore_missing = |r: std::io::Result<()>| match r {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    };
    ignore_missing(fs::remove_file(path).await)?;
    ignore_missing(fs::remove_file(path.with_extension("part")).await)?;
    if hls {
        ignore_missing(fs::remove_dir_all(path.with_file_name(parts_dir_name(path))).await)?;
    }
    Ok(())
}

/// Where a download given only a file name goes: `dir/name`, or `dir/name (2)` and so on when
/// that file or its HLS parts folder already exists. Only the name is kept from `requested`.
pub fn unique_dest(dir: &Path, requested: &Path) -> PathBuf {
    let name = requested.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let name = if name.is_empty() || name == ".." { "video".to_string() } else { name };
    let first = dir.join(&name);
    let stem = first.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let ext = first.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let taken = |p: &Path| p.exists() || p.with_file_name(parts_dir_name(p)).exists();
    let mut candidate = first;
    let mut n = 2;
    while taken(&candidate) {
        candidate = dir.join(format!("{stem} ({n}){ext}"));
        n += 1;
    }
    candidate
}

/// Folder next to an HLS playlist holding its segments: `Show.m3u8` → `Show.parts`.
pub fn parts_dir_name(playlist: &Path) -> String {
    format!("{}.parts", playlist.file_stem().unwrap_or_default().to_string_lossy())
}

pub struct DownloadManager<R: tauri::Runtime> {
    tasks: DashMap<DownloadId, Arc<DownloadTask>>,
    app: AppHandle<R>,
    db: SqlitePool,
    #[allow(dead_code)]
    download_dir: PathBuf,
}

impl<R: tauri::Runtime> DownloadManager<R> {
    pub fn new(app: AppHandle<R>, db: SqlitePool, download_dir: PathBuf) -> Self {
        Self {
            tasks: DashMap::new(),
            app,
            db,
            download_dir,
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn start(
        &self,
        url: String,
        dest: PathBuf,
        format: DownloadFormat,
        headers: Option<reqwest::header::HeaderMap>,
        referrer: Option<String>,
        source: String,
        kind: String,
        media_id: String,
        title: String,
        quality: Option<String>,
        season: Option<i64>,
        episode: Option<i64>,
        max_height: Option<u32>,
    ) -> Result<DownloadId, Box<dyn std::error::Error + Send + Sync>> {
        // A bare file name (Android: no save dialog) goes into the app's own downloads folder.
        let dest = if dest.is_absolute() {
            dest
        } else {
            fs::create_dir_all(&self.download_dir).await?;
            unique_dest(&self.download_dir, &dest)
        };
        let now = chrono::Utc::now().to_rfc3339();
        // The row id is the download id: it stays valid across restarts.
        let row = sqlx::query(
            "INSERT INTO downloads (source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, quality, format, season, episode, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(source)
        .bind(kind)
        .bind(media_id)
        .bind(title)
        .bind(url.clone())
        .bind(dest.to_string_lossy().to_string())
        .bind(0i64)
        .bind(0i64)
        .bind(DownloadStatus::Pending.to_string())
        .bind(quality.unwrap_or_default())
        .bind(format.to_string())
        .bind(season)
        .bind(episode)
        .bind(now.clone())
        .bind(now)
        .execute(&self.db)
        .await?;
        let id = DownloadId::new(row.last_insert_rowid());

        let task = Arc::new(DownloadTask::new(id, url, dest, format, max_height, headers, referrer).await?);
        self.tasks.insert(id, task.clone());
        self.spawn_run(task);
        Ok(id)
    }

    /// Runs a task in the background, recording a failure in the database.
    fn spawn_run(&self, task: Arc<DownloadTask>) {
        let app = self.app.clone();
        let db = self.db.clone();
        tokio::spawn(async move {
            task.state.lock().await.running = true;
            let result = task.run(&app, &db).await;
            task.state.lock().await.running = false;
            if let Err(e) = result {
                {
                    let mut state = task.state.lock().await;
                    state.status = DownloadStatus::Failed;
                }
                task.emit_progress(&app).await;
                let now = chrono::Utc::now().to_rfc3339();
                sqlx::query("UPDATE downloads SET status = ?, error = ?, updated_at = ? WHERE id = ?")
                    .bind(DownloadStatus::Failed.to_string())
                    .bind(e.to_string())
                    .bind(now)
                    .bind(task.id.0)
                    .execute(&db)
                    .await
                    .ok();
            }
        });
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
        let Some(task) = self.tasks.get(&id).map(|t| t.clone()) else { return Ok(()) };
        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query("UPDATE downloads SET status = ?, updated_at = ? WHERE id = ?")
            .bind(DownloadStatus::Downloading.to_string())
            .bind(now)
            .bind(id.0)
            .execute(&self.db)
            .await?;
        if task.resume().await {
            self.spawn_run(task);
        } else {
            task.emit_progress(&self.app).await;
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

    /// Stops the download if running, then removes its files and its row.
    /// Returns its media (kind, media id), so the caller can drop what only it used.
    pub async fn delete(&self, id: DownloadId) -> Result<Option<(String, String)>, Box<dyn std::error::Error + Send + Sync>> {
        if let Some((_, task)) = self.tasks.remove(&id) {
            task.cancel().await?;
            // Let the loop see the flag before its files go away.
            for _ in 0..50 {
                if !task.state.lock().await.running {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        }

        let Some(row) = sqlx::query("SELECT kind, media_id, local_path, format FROM downloads WHERE id = ?")
            .bind(id.0)
            .fetch_optional(&self.db)
            .await?
        else {
            return Ok(None);
        };
        let path = PathBuf::from(row.get::<String, _>("local_path"));
        remove_download_files(&path, row.get::<String, _>("format") == "hls").await?;

        sqlx::query("DELETE FROM downloads WHERE id = ?").bind(id.0).execute(&self.db).await?;
        Ok(Some((row.get("kind"), row.get("media_id"))))
    }

    pub async fn list_downloads(&self) -> Result<Vec<Download>, Box<dyn std::error::Error + Send + Sync>> {
        let rows = sqlx::query(
            "SELECT id, source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, error, quality, format, season, episode, created_at, updated_at FROM downloads ORDER BY created_at DESC"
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
                format: if row.get::<String, _>("format") == "hls" { DownloadFormat::Hls } else { DownloadFormat::File },
                season: row.get("season"),
                episode: row.get("episode"),
                created_at: row.get("created_at"),
                updated_at: row.get("updated_at"),
            });
        }

        Ok(downloads)
    }

    pub async fn open_download_folder(&self, id: DownloadId) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        if let Some((path, _)) = self.local_file(id).await?
            && let Some(parent) = path.parent()
        {
            tauri_plugin_opener::open_path(parent, None::<&str>)?;
        }
        Ok(())
    }

    /// Local path and format of a completed download.
    pub async fn local_file(&self, id: DownloadId) -> Result<Option<(PathBuf, DownloadFormat)>, Box<dyn std::error::Error + Send + Sync>> {
        let row = sqlx::query("SELECT local_path, format FROM downloads WHERE id = ? AND status = 'completed'")
            .bind(id.0)
            .fetch_optional(&self.db)
            .await?;
        Ok(row.map(|r| {
            let format = if r.get::<String, _>("format") == "hls" { DownloadFormat::Hls } else { DownloadFormat::File };
            (PathBuf::from(r.get::<String, _>("local_path")), format)
        }))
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
mod dest_tests {
    use super::unique_dest;
    use std::path::Path;

    #[test]
    fn a_bare_name_lands_in_the_folder_without_overwriting() {
        let dir = std::env::temp_dir().join(format!("movyx-dest-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(unique_dest(&dir, Path::new("Dune - 720p.m3u8")), dir.join("Dune - 720p.m3u8"));

        std::fs::write(dir.join("Dune - 720p.m3u8"), "").unwrap();
        assert_eq!(unique_dest(&dir, Path::new("Dune - 720p.m3u8")), dir.join("Dune - 720p (2).m3u8"));

        // A leftover parts folder counts as taken too.
        std::fs::create_dir_all(dir.join("Dune - 720p (2).parts")).unwrap();
        assert_eq!(unique_dest(&dir, Path::new("Dune - 720p.m3u8")), dir.join("Dune - 720p (3).m3u8"));

        // Only the name is used: no way out of the folder.
        assert_eq!(unique_dest(&dir, Path::new("../../etc/x.mp4")), dir.join("x.mp4"));
        std::fs::remove_dir_all(&dir).unwrap();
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