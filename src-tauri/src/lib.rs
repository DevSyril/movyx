use tauri_plugin_sql::{Migration, MigrationKind};

fn migrations() -> Vec<Migration> {
    vec![Migration {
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
    }]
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
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
