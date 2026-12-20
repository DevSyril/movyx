use std::path::PathBuf;
use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind, DbInstances, DbPool};

pub mod capture;
pub mod guard;
pub mod download;

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "initial schema",
            kind: MigrationKind::Up,
            sql: r#"
CREATE TABLE watchlist (
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  poster TEXT,
  year INTEGER,
  status TEXT NOT NULL DEFAULT 'todo',
  rating INTEGER,
  progress INTEGER NOT NULL DEFAULT 0,
  total INTEGER,
  added_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (source, kind, id)
);
CREATE TABLE movie_nights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  chosen_item TEXT
);
CREATE TABLE night_guests (
  night_id INTEGER NOT NULL REFERENCES movie_nights(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  PRIMARY KEY (night_id, name)
);
CREATE TABLE night_candidates (
  night_id INTEGER NOT NULL REFERENCES movie_nights(id) ON DELETE CASCADE,
  ref TEXT NOT NULL,
  title TEXT NOT NULL,
  poster TEXT,
  PRIMARY KEY (night_id, ref)
);
CREATE TABLE night_votes (
  night_id INTEGER NOT NULL REFERENCES movie_nights(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  candidate_ref TEXT NOT NULL,
  PRIMARY KEY (night_id, guest_name)
);
CREATE TABLE followed_teams (
  team_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  crest TEXT
);
"#,
        },
        Migration {
            version: 2,
            description: "downloads table",
            kind: MigrationKind::Up,
            sql: r#"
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
  UNIQUE(source, kind, media_id, quality)
);
"#,
        },
        Migration {
            version: 3,
            description: "downloads: episodes and HLS",
            kind: MigrationKind::Up,
            // SQLite cannot drop a UNIQUE constraint: rebuild the table. The old
            // one blocked two episodes of a series at the same quality.
            sql: r#"
CREATE TABLE downloads_new (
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
  format TEXT NOT NULL DEFAULT 'file',
  season INTEGER,
  episode INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO downloads_new (id, source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, error, quality, created_at, updated_at)
  SELECT id, source, kind, media_id, title, stream_url, local_path, total_bytes, downloaded_bytes, status, error, quality, created_at, updated_at FROM downloads;
DROP TABLE downloads;
ALTER TABLE downloads_new RENAME TO downloads;
CREATE INDEX downloads_media ON downloads (kind, media_id);
"#,
        },
        Migration {
            version: 4,
            description: "title sheets kept for offline viewing",
            kind: MigrationKind::Up,
            sql: r#"
CREATE TABLE offline_details (
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY (source, kind, id)
);
"#,
        },
        Migration {
            version: 5,
            description: "watch history",
            kind: MigrationKind::Up,
            // One row per film or episode (season and episode are 0 for a film).
            // next_*: the episode that follows, offered once this one is finished.
            sql: r#"
CREATE TABLE watch_history (
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  season INTEGER NOT NULL DEFAULT 0,
  episode INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  poster TEXT,
  year INTEGER,
  position REAL NOT NULL,
  duration REAL NOT NULL,
  finished INTEGER NOT NULL DEFAULT 0,
  next_season INTEGER,
  next_episode INTEGER,
  player TEXT,
  watched_at TEXT NOT NULL,
  PRIMARY KEY (source, kind, id, season, episode)
);
CREATE INDEX watch_history_date ON watch_history (watched_at);
"#,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:movyx.db", migrations())
                .build(),
        )
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .register_asynchronous_uri_scheme_protocol(download::media_protocol::SCHEME, |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(download::media_protocol::serve(app, request).await);
            });
        })
        .setup(|app| {
            // The main window is built here (create: false in tauri.conf.json) to guard it
            // from the start: no navigation away from the app, no popups.
            let config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .ok_or("no window labelled main in tauri.conf.json")?;
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?
                .on_navigation(guard::is_allowed_navigation)
                .initialization_script_for_all_frames(include_str!("player_language.js"))
                .initialization_script_for_all_frames(include_str!("player_capture.js"))
                .initialization_script_for_all_frames(include_str!("player_progress.js"));
            #[cfg(desktop)]
            let window = window.on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
            window.build()?;

            let app_handle = app.handle().clone();
            let db_instances: tauri::State<'_, DbInstances> = app.state();
            // Downloads saved without a dialog (Android) live in the app's private data folder.
            let download_dir = app
                .path()
                .app_data_dir()
                .map(|d| d.join("downloads"))
                .unwrap_or_else(|_| PathBuf::from("downloads"));
            
            let instances = tauri::async_runtime::block_on(async {
                db_instances.0.read().await
            });
            
            if let Some(DbPool::Sqlite(pool)) = instances.get("sqlite:movyx.db") {
                app.manage(download::init_download_manager(app_handle, pool.clone(), download_dir));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            download::download_media,
            download::pause_download,
            download::resume_download,
            download::cancel_download,
            download::list_downloads,
            download::delete_download,
            download::open_download_folder,
            download::compute_checksum,
            capture::capture_stream,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}