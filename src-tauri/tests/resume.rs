use movyx_lib::download::progress::DownloadStatus;
use movyx_lib::download::init_download_manager_test;
use sqlx::{SqlitePool, Row};
use tempfile::TempDir;
use tauri::test::mock_app;
use tauri::AppHandle;

async fn setup_test_db() -> (SqlitePool, TempDir) {
    let temp_dir = TempDir::new().unwrap();
    let db_path = temp_dir.path().join("test.db");
    let pool = SqlitePool::connect(&format!("sqlite:{}?mode=rwc", db_path.display())).await.unwrap();
    
    sqlx::query(
        r#"
        CREATE TABLE downloads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source TEXT NOT NULL,
            kind TEXT NOT NULL,
            media_id TEXT NOT NULL,
            title TEXT NOT NULL,
            stream_url TEXT NOT NULL,
            local_path TEXT NOT NULL,
            total_bytes INTEGER,
            downloaded_bytes INTEGER DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending',
            error TEXT,
            quality TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            format TEXT NOT NULL DEFAULT 'file',
            season INTEGER,
            episode INTEGER
        );
        "#,
    )
    .execute(&pool)
    .await
    .unwrap();
    
    (pool, temp_dir)
}

async fn create_test_app() -> AppHandle<tauri::test::MockRuntime> {
    let app = mock_app();
    app.handle().clone()
}

#[tokio::test]
async fn test_resume_partial_download() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let dest = download_dir.path().join("test_video.mp4");
    
    let id = state.0.start(
        "http://example.com/video.mp4".to_string(),
        dest.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "123".to_string(),
        "Test Video".to_string(),
        Some("1080p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads.len(), 1);
    assert_eq!(downloads[0].status, DownloadStatus::Pending);
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads[0].id, id);
}

#[tokio::test]
async fn test_pause_resume_cancel_state_transitions() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let dest = download_dir.path().join("test_video.mp4");
    
    let id = state.0.start(
        "http://example.com/video.mp4".to_string(),
        dest.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "123".to_string(),
        "Test Video".to_string(),
        Some("1080p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    state.0.pause(id).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads[0].status, DownloadStatus::Paused);
    
    state.0.resume(id).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert!(matches!(downloads[0].status, DownloadStatus::Downloading | DownloadStatus::Pending));
    
    state.0.cancel(id).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads[0].status, DownloadStatus::Cancelled);
}

#[tokio::test]
async fn test_download_persistence_after_cancel() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let dest = download_dir.path().join("test_video.mp4");
    
    let id = state.0.start(
        "http://example.com/video.mp4".to_string(),
        dest.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "123".to_string(),
        "Test Video".to_string(),
        Some("1080p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    state.0.cancel(id).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads[0].status, DownloadStatus::Cancelled);
    assert_eq!(downloads[0].id, id);
    
    let row = sqlx::query("SELECT status FROM downloads WHERE id = ?")
        .bind(id.0)
        .fetch_one(&pool)
        .await
        .unwrap();
    
    let status: String = row.get("status");
    assert_eq!(status, "cancelled");
}

#[tokio::test]
async fn test_multiple_downloads_independent_state() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let dest1 = download_dir.path().join("video1.mp4");
    let dest2 = download_dir.path().join("video2.mp4");
    
    let id1 = state.0.start(
        "http://example.com/video1.mp4".to_string(),
        dest1.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "123".to_string(),
        "Test Video 1".to_string(),
        Some("1080p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    let id2 = state.0.start(
        "http://example.com/video2.mp4".to_string(),
        dest2.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "456".to_string(),
        "Test Video 2".to_string(),
        Some("720p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    state.0.pause(id1).await.unwrap();
    state.0.cancel(id2).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads.len(), 2);
    
    for d in downloads {
        if d.id == id1 {
            assert_eq!(d.status, DownloadStatus::Paused);
        } else if d.id == id2 {
            assert_eq!(d.status, DownloadStatus::Cancelled);
        }
    }
}

#[tokio::test]
async fn test_resume_with_existing_partial_file() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let dest = download_dir.path().join("resume_test.mp4");
    
    tokio::fs::write(&dest, b"partial content").await.unwrap();
    
    let id = state.0.start(
        "http://example.com/video.mp4".to_string(),
        dest.clone(),
        movyx_lib::download::DownloadFormat::File,
        None,
        None,
        "test".to_string(),
        "movie".to_string(),
        "789".to_string(),
        "Resume Test".to_string(),
        Some("1080p".to_string()),
        None,
        None,
            None,
    ).await.unwrap();
    
    let downloads = state.0.list_downloads().await.unwrap();
    assert_eq!(downloads[0].downloaded_bytes, 0);
    
    state.0.cancel(id).await.unwrap();
}

#[tokio::test]
async fn test_download_task_status_transitions() {
    use movyx_lib::download::progress::DownloadStatus;
    
    assert_eq!(DownloadStatus::Pending.to_string(), "pending");
    assert_eq!(DownloadStatus::Downloading.to_string(), "downloading");
    assert_eq!(DownloadStatus::Paused.to_string(), "paused");
    assert_eq!(DownloadStatus::Completed.to_string(), "completed");
    assert_eq!(DownloadStatus::Failed.to_string(), "failed");
    assert_eq!(DownloadStatus::Cancelled.to_string(), "cancelled");
}
