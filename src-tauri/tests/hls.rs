//! End to end: a master playlist on a local HTTP server is downloaded to a
//! local playlist + segments, with the key fetched and URIs rewritten.

use movyx_lib::download::progress::DownloadStatus;
use movyx_lib::download::{init_download_manager_test, DownloadFormat};
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::time::Duration;
use tempfile::TempDir;
use tauri::test::mock_app;

/// Serves `routes` (path → body) over HTTP/1.1, one request per connection.
fn serve(routes: HashMap<&'static str, Vec<u8>>) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let mut stream = stream.unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut request_line = String::new();
            reader.read_line(&mut request_line).unwrap();
            loop {
                let mut header = String::new();
                if reader.read_line(&mut header).unwrap() == 0 || header == "\r\n" {
                    break;
                }
            }
            let path = request_line.split_whitespace().nth(1).unwrap_or("/");
            let path = path.split('?').next().unwrap();
            let (status, body) = match routes.get(path) {
                Some(body) => ("200 OK", body.clone()),
                None => ("404 Not Found", Vec::new()),
            };
            write!(stream, "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).unwrap();
            stream.write_all(&body).unwrap();
        }
    });
    format!("http://{addr}")
}

async fn db() -> (SqlitePool, TempDir) {
    let dir = TempDir::new().unwrap();
    let pool = SqlitePool::connect(&format!("sqlite:{}?mode=rwc", dir.path().join("t.db").display())).await.unwrap();
    sqlx::query(
        "CREATE TABLE downloads (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, kind TEXT NOT NULL, media_id TEXT NOT NULL, title TEXT NOT NULL, stream_url TEXT NOT NULL, local_path TEXT NOT NULL, total_bytes INTEGER, downloaded_bytes INTEGER DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', error TEXT, quality TEXT, format TEXT NOT NULL DEFAULT 'file', season INTEGER, episode INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
    )
    .execute(&pool)
    .await
    .unwrap();
    (pool, dir)
}

#[tokio::test]
async fn downloads_a_master_playlist_for_offline_playback() {
    let mut routes = HashMap::new();
    routes.insert(
        "/master.m3u8",
        b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900\nhd/index.m3u8\n".to_vec(),
    );
    routes.insert(
        "/hd/index.m3u8",
        b"#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXT-X-KEY:METHOD=AES-128,URI=\"/keys/k1\"\n#EXTINF:4,\na.ts?tok=1\n#EXTINF:4,\nb.ts\n#EXTINF:2,\nc.ts\n#EXT-X-ENDLIST\n".to_vec(),
    );
    routes.insert("/keys/k1", vec![7u8; 16]);
    routes.insert("/hd/a.ts", vec![1u8; 1000]);
    routes.insert("/hd/b.ts", vec![2u8; 1000]);
    routes.insert("/hd/c.ts", vec![3u8; 500]);
    let base = serve(routes);

    let (pool, _db_dir) = db().await;
    let out = TempDir::new().unwrap();
    let app = mock_app();
    let state = init_download_manager_test(app.handle().clone(), pool, out.path().to_path_buf());
    let dest = out.path().join("Show S01E02 - 1080p.m3u8");

    let id = state
        .0
        .start(
            format!("{base}/master.m3u8"),
            dest.clone(),
            DownloadFormat::Hls,
            None,
            None,
            "movySx".into(),
            "tv".into(),
            "42".into(),
            "Show S01E02".into(),
            Some("1080p".into()),
            Some(1),
            Some(2),
            None,
        )
        .await
        .unwrap();

    let mut download = None;
    for _ in 0..100 {
        let list = state.0.list_downloads().await.unwrap();
        let d = list.into_iter().find(|d| d.id == id).unwrap();
        if matches!(d.status, DownloadStatus::Completed | DownloadStatus::Failed) {
            download = Some(d);
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let d = download.expect("download did not finish");
    assert_eq!(d.status, DownloadStatus::Completed, "error: {:?}", d.error);
    assert_eq!(d.format, DownloadFormat::Hls);
    assert_eq!((d.season, d.episode), (Some(1), Some(2)));
    assert_eq!(d.downloaded_bytes, 16 + 1000 + 1000 + 500);

    let playlist = std::fs::read_to_string(&dest).unwrap();
    assert!(playlist.contains("URI=\"Show S01E02 - 1080p.parts/extra_001.key\""), "{playlist}");
    assert!(playlist.contains("Show S01E02 - 1080p.parts/seg_00003.ts\n#EXT-X-ENDLIST"), "{playlist}");
    assert!(!playlist.contains("127.0.0.1"));

    let parts = out.path().join("Show S01E02 - 1080p.parts");
    assert_eq!(std::fs::read(parts.join("seg_00002.ts")).unwrap(), vec![2u8; 1000]);
    assert_eq!(std::fs::read(parts.join("extra_001.key")).unwrap(), vec![7u8; 16]);
    assert!(!parts.join("seg_00001.part").exists());

    // The protocol serves it back, and nothing outside it.
    let (path, format) = state.0.local_file(id).await.unwrap().unwrap();
    assert_eq!(path, dest);
    assert!(movyx_lib::download::media_protocol::resolve(&path, format, "Show S01E02 - 1080p.parts/seg_00001.ts").is_some());
    assert!(movyx_lib::download::media_protocol::resolve(&path, format, "t.db").is_none());
}

#[tokio::test]
async fn a_live_stream_fails_with_a_clear_error() {
    let mut routes = HashMap::new();
    routes.insert("/live.m3u8", b"#EXTM3U\n#EXTINF:4,\na.ts\n".to_vec());
    let base = serve(routes);
    let (pool, _db_dir) = db().await;
    let out = TempDir::new().unwrap();
    let app = mock_app();
    let state = init_download_manager_test(app.handle().clone(), pool, out.path().to_path_buf());

    let id = state
        .0
        .start(format!("{base}/live.m3u8"), out.path().join("x.m3u8"), DownloadFormat::Hls, None, None, "s".into(), "movie".into(), "1".into(), "X".into(), None, None, None, None)
        .await
        .unwrap();

    for _ in 0..100 {
        let d = state.0.list_downloads().await.unwrap().into_iter().find(|d| d.id == id).unwrap();
        if d.status == DownloadStatus::Failed {
            assert!(d.error.unwrap().contains("direct"));
            return;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("live stream download should fail");
}

async fn wait_done<R: tauri::Runtime>(
    state: &movyx_lib::download::DownloadState<movyx_lib::download::DownloadManager<R>>,
    id: movyx_lib::download::DownloadId,
) -> movyx_lib::download::Download {
    for _ in 0..100 {
        let d = state.0.list_downloads().await.unwrap().into_iter().find(|d| d.id == id).unwrap();
        if matches!(d.status, DownloadStatus::Completed | DownloadStatus::Failed) {
            return d;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("download did not finish");
}

#[tokio::test]
async fn respects_the_quality_limit_then_deletes_everything() {
    let mut routes = HashMap::new();
    routes.insert(
        "/master.m3u8",
        b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080\nhd.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=854x480\nsd.m3u8\n".to_vec(),
    );
    routes.insert("/hd.m3u8", b"#EXTM3U\n#EXTINF:4,\nhd.ts\n#EXT-X-ENDLIST\n".to_vec());
    routes.insert("/sd.m3u8", b"#EXTM3U\n#EXTINF:4,\nsd.ts\n#EXT-X-ENDLIST\n".to_vec());
    routes.insert("/hd.ts", vec![9u8; 4000]);
    routes.insert("/sd.ts", vec![4u8; 400]);
    let base = serve(routes);
    let (pool, _db_dir) = db().await;
    let out = TempDir::new().unwrap();
    let app = mock_app();
    let state = init_download_manager_test(app.handle().clone(), pool, out.path().to_path_buf());
    let dest = out.path().join("Film.m3u8");

    let id = state
        .0
        .start(format!("{base}/master.m3u8"), dest.clone(), DownloadFormat::Hls, None, None, "vidy".into(), "movie".into(), "550".into(), "Film".into(), None, None, None, Some(720))
        .await
        .unwrap();
    let d = wait_done(&state, id).await;
    assert_eq!(d.status, DownloadStatus::Completed, "error: {:?}", d.error);
    assert_eq!(d.downloaded_bytes, 400, "the 480p variant, not the 1080p one");
    let parts = out.path().join("Film.parts");
    assert!(parts.join("seg_00001.ts").exists());

    let media = state.0.delete(id).await.unwrap();
    assert_eq!(media, Some(("movie".to_string(), "550".to_string())));
    assert!(!dest.exists());
    assert!(!parts.exists());
    assert!(state.0.list_downloads().await.unwrap().is_empty());
    // deleting twice is harmless
    assert_eq!(state.0.delete(id).await.unwrap(), None);
}
