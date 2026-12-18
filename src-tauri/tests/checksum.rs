use movyx_lib::download::init_download_manager_test;
use sqlx::SqlitePool;
use tempfile::TempDir;
use tauri::test::mock_app;
use tauri::AppHandle;
use sha2::{Digest, Sha256};
use tokio::fs;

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
async fn test_compute_checksum_sha256() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file = download_dir.path().join("checksum_test.txt");
    let content = b"Hello, World! This is a test file for checksum verification.";
    fs::write(&test_file, content).await.unwrap();
    
    let expected_hash = {
        let mut hasher = Sha256::new();
        hasher.update(content);
        format!("{:x}", hasher.finalize())
    };
    
    let computed = state.0.compute_checksum(&test_file).await.unwrap();
    assert_eq!(computed, expected_hash);
}

#[tokio::test]
async fn test_compute_checksum_empty_file() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file = download_dir.path().join("empty.txt");
    fs::write(&test_file, b"").await.unwrap();
    
    let expected_hash = {
        let mut hasher = Sha256::new();
        hasher.update(b"");
        format!("{:x}", hasher.finalize())
    };
    
    let computed = state.0.compute_checksum(&test_file).await.unwrap();
    assert_eq!(computed, expected_hash);
}

#[tokio::test]
async fn test_compute_checksum_large_file() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file = download_dir.path().join("large.bin");
    let content = vec![0x42u8; 100_000];
    fs::write(&test_file, &content).await.unwrap();
    
    let expected_hash = {
        let mut hasher = Sha256::new();
        hasher.update(&content);
        format!("{:x}", hasher.finalize())
    };
    
    let computed = state.0.compute_checksum(&test_file).await.unwrap();
    assert_eq!(computed, expected_hash);
}

#[tokio::test]
async fn test_compute_checksum_unicode_content() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file = download_dir.path().join("unicode.txt");
    let content = "Hello 世界 🌍 café naïve résumé".as_bytes();
    fs::write(&test_file, content).await.unwrap();
    
    let expected_hash = {
        let mut hasher = Sha256::new();
        hasher.update(content);
        format!("{:x}", hasher.finalize())
    };
    
    let computed = state.0.compute_checksum(&test_file).await.unwrap();
    assert_eq!(computed, expected_hash);
}

#[tokio::test]
async fn test_compute_checksum_deterministic() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file = download_dir.path().join("deterministic.txt");
    let content = b"Deterministic test content";
    fs::write(&test_file, content).await.unwrap();
    
    let hash1 = state.0.compute_checksum(&test_file).await.unwrap();
    let hash2 = state.0.compute_checksum(&test_file).await.unwrap();
    let hash3 = state.0.compute_checksum(&test_file).await.unwrap();
    
    assert_eq!(hash1, hash2);
    assert_eq!(hash2, hash3);
}

#[tokio::test]
async fn test_compute_checksum_different_files_different_hashes() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_file1 = download_dir.path().join("file1.txt");
    let test_file2 = download_dir.path().join("file2.txt");
    
    fs::write(&test_file1, b"Content A").await.unwrap();
    fs::write(&test_file2, b"Content B").await.unwrap();
    
    let hash1 = state.0.compute_checksum(&test_file1).await.unwrap();
    let hash2 = state.0.compute_checksum(&test_file2).await.unwrap();
    
    assert_ne!(hash1, hash2);
}

#[tokio::test]
async fn test_compute_checksum_nonexistent_file() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let nonexistent = download_dir.path().join("nonexistent.txt");
    
    let result = state.0.compute_checksum(&nonexistent).await;
    assert!(result.is_err());
}

#[tokio::test]
async fn test_compute_checksum_known_sha256_vectors() {
    let (pool, temp_dir) = setup_test_db().await;
    let app = create_test_app().await;
    let download_dir = TempDir::new().unwrap();
    
    let state = init_download_manager_test(app.clone(), pool.clone(), download_dir.path().to_path_buf());
    
    let test_cases = vec![
        (b"" as &[u8], "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"),
        (b"a", "ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb"),
        (b"abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
        (b"message digest", "f7846f55cf23e14eebeab5b4e1550cad5b509e3348fbc4efa3a1413d393cb650"),
        (b"abcdefghijklmnopqrstuvwxyz", "71c480df93d6ae2f1efad1447c66c9525e316218cf51fc8d9ed832f2daf18b73"),
    ];
    
    for (i, (content, expected)) in test_cases.iter().enumerate() {
        let test_file = download_dir.path().join(format!("vector_{}.txt", i));
        fs::write(&test_file, content).await.unwrap();
        
        let computed = state.0.compute_checksum(&test_file).await.unwrap();
        assert_eq!(computed, *expected, "Failed for test case {}", i);
    }
}
