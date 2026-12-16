# PRD: Movyx — Personal Media Center

## 1. Summary

**Movyx** is a cross-platform (Windows, Linux, Android) desktop/mobile app that aggregates movies, series, anime/manga, games, and football matches from multiple sources into one unified interface. It adds a personal watchlist, cinema-night planner, and offline download capability. The app has no catalog of its own — it federates search and details from TMDB, AniList, RAWG, and custom scrapers for streaming sites (movy.sx, anime-sama.tv, french-stream.net, etc.) via an extensible plugin system.

## 2. Contacts

| Role | Name |
|------|------|
| Product Owner | devsyril (personal project) |
| Engineering | devsyril |
| Design | devsyril (Ant Design) |

## 3. Background

**Problem**: I want a single app to discover, track, and watch content across fragmented sources. Official APIs (TMDB, AniList) provide metadata but not streams. Unofficial streaming sites have the content but no APIs, unstable URLs, and anti-scraping measures. Existing solutions (Stremio, Plex, Kodi) are either too heavy, require server setup, or lack a clean mobile/desktop experience with offline downloads.

**Why now**: Tauri 2 enables a single codebase for desktop + Android. Rust backend can handle scraping, downloading, and media playback reliably. Ant Design provides a polished, accessible UI out of the box.

**Current state**: Core app exists with TMDB/AniList/RAWG search, watchlist, cinema nights, football, settings. Missing: streaming scrapers, download engine, Ant Design migration, Android build config, plugin system.

## 4. Objective (SMART Key Results)

**Goal**: Ship a v1.0 that lets me search across all sources, add to watchlist, plan cinema nights, and download for offline viewing on desktop and Android.

| KR | Target | Measurement |
|----|--------|-------------|
| KR1: Unified search returns results from TMDB, AniList, RAWG, and 3+ streaming scrapers | ≥ 5 sources | Automated test: search "matrix" returns items from all configured sources |
| KR2: Watchlist CRUD works offline (local SQLite) | 100% | Integration test: add/remove/update persists after app restart |
| KR3: Cinema night creation + guest voting flows end-to-end | 100% | E2E test: create night → add candidates → guests vote → results tallied |
| KR4: Download a movie/episode to local file, playable offline | ≥ 1 format (MP4) | Manual test: download → kill network → play from file |
| KR5: Android APK builds and runs core flows (search, watchlist, settings) | Pass | CI: `tauri android build` produces installable APK |
| KR6: Ant Design migration complete — no custom CSS for core components | 0 custom component styles | Lint: no `.card`, `.btn`, `.panel` classes in TSX files |

## 5. Market Segments (Jobs-to-Be-Done)

| Segment | JTBD | Current Workaround |
|---------|------|-------------------|
| **Solo viewer** | "When I want to watch something tonight, help me find it across all my sources and remember where I left off." | Browser bookmarks, Notion list, multiple tabs |
| **Cinema-night host** | "When I plan a movie night with friends, let us propose/vote on titles and send calendar invites." | WhatsApp group, Doodle poll, shared spreadsheet |
| **Commuter/Traveler** | "When I'm offline (train, plane), let me watch downloaded episodes without DRM hassle." | Manual `yt-dlp` + file transfer, VLC on phone |
| **Anime fan** | "When a new season airs, track episodes across simulcast sites and fansubs in one place." | Multiple site tabs, AniList + manual tracking |

## 6. Value Proposition (Value Curve)

| Factor | Movyx | Stremio | Plex | Kodi | Browser |
|--------|-------|---------|------|------|---------|
| **Unified search (official + unofficial)** | ★★★★★ | ★★★☆☆ | ★★☆☆☆ | ★★☆☆☆ | ★★☆☆☆ |
| **Offline downloads (MP4)** | ★★★★★ | ★★☆☆☆ | ★★★★☆ | ★★★☆☆ | ★☆☆☆☆ |
| **Native desktop + Android (single codebase)** | ★★★★★ | ★★★☆☆ | ★★★☆☆ | ★★★☆☆ | ★★★★★ |
| **Cinema-night planning (voting, calendar)** | ★★★★★ | ☆☆☆☆☆ | ☆☆☆☆☆ | ☆☆☆☆☆ | ★★☆☆☆ |
| **No server / self-hosted** | ★★★★★ | ★★★★★ | ★☆☆☆☆ | ★★★☆☆ | ★★★★★ |
| **Privacy (local-first, no account)** | ★★★★★ | ★★☆☆☆ | ★★★☆☆ | ★★★★★ | ★★☆☆☆ |
| **Extensible scraper plugins** | ★★★★☆ | ★★★☆☆ | ★☆☆☆☆ | ★★★☆☆ | ☆☆☆☆☆ |

## 7. Solution (P0 / P1 / P2)

### P0 — Must Have for v1.0

| ID | Feature | Notes |
|----|---------|-------|
| 7.1 | **Ant Design migration** | Replace custom CSS with Ant Design v5 components (Layout, Menu, Card, Button, Input, Select, Modal, Table, Tabs, Spin, Alert, Tag, Badge, Avatar, Popover, Tooltip, Drawer, Pagination, Rate, Slider, Switch, Collapse, Divider, Space, Grid, List, Skeleton, Result, Empty, Affix, Anchor, BackTop, ConfigProvider, theme token customization). |
| 7.2 | **Plugin system for scrapers** | TypeScript interface `ScraperPlugin` with `search(q)`, `details(id)`, `streams(id)`, `download(streamUrl, dest)`. Load from `src/plugins/*.ts` at runtime. Built-in: `movySx`, `animeSama`, `frenchStream`. |
| 7.3 | **Unified search integration** | Extend `searchAll()` to call plugin scrapers in parallel. Handle rate limits, CAPTCHAs, selector drift. Cache HTML for 5 min. |
| 7.4 | **Stream resolution & playback** | On TitlePage, show "Sources" tab with playable links per plugin. Use `<video>` with HLS (`hls.js`) or MP4. Pass referrer/headers from scraper. |
| 7.5 | **Download engine (Rust)** | Tauri command `download_media(streamUrl, destPath, headers?)` using `reqwest` with resume, progress events, checksum. Store metadata in SQLite (`downloads` table). |
| 7.6 | **Offline cache (IndexedDB + Service Worker)** | For streaming (non-download): cache segments via SW. Fallback to IndexedDB for manifest. Max 2 GB quota. |
| 7.7 | **Android support** | Configure `tauri.conf.json` for mobile: `bundle.identifier`, permissions (INTERNET, WRITE_EXTERNAL_STORAGE, FOREGROUND_SERVICE), `minSdkVersion 24`, icon set. Test on emulator + device. |
| 7.8 | **Settings: plugin toggles & credentials** | Per-plugin enable/disable, optional login (cookie import), custom headers. Store encrypted via Tauri `secure-store` or SQLCipher. |

### P1 — Should Have for v1.1

| ID | Feature | Notes |
|----|---------|-------|
| 7.9 | **Background download queue** | Persistent queue with pause/resume, retry, bandwidth limit, Wi-Fi only toggle. Notification on completion. |
| 7.10 | **Subtitle support** | Detect `.srt`/`.vtt` alongside video, load in `<track>`, offset sync. Download subtitles with video. |
| 7.11 | **Trakt.tv sync (optional)** | Sync watchlist/progress to Trakt for backup & cross-device. OAuth flow. |
| 7.12 | **Smart cinema-night suggestions** | Based on watchlist overlap, genre preferences, runtime constraints. |
| 7.13 | **Plugin marketplace (local JSON registry)** | `plugins.json` with name, version, repo URL, hash. One-click install/update. |

### P2 — Nice to Have (Post v1.0)

| ID | Feature | Notes |
|----|---------|-------|
| 7.14 | **Chromecast / AirPlay sender** | Cast local or streamed video to TV. |
| 7.15 | **Multi-profile (family)** | Separate watchlists, PIN-protected profiles. |
| 7.16 | **Auto-skip intros/recaps** | Fingerprint audio, skip markers from community. |
| 7.17 | **PWA fallback** | Vite PWA manifest for browser access when native not available. |

## 8. Release Plan

| Horizon | Scope | Target Date |
|---------|-------|-------------|
| **Now (v1.0)** | P0 items 7.1–7.8 | 6–8 weeks |
| **Next (v1.1)** | P1 items 7.9–7.13 | +4 weeks |
| **Later (v1.2+)** | P2 items 7.14–7.17 | TBD |

### Explicit Deferrals
- Server/backend component (Plex/Jellyfin style) — not needed for personal use
- iOS build — Tauri iOS support still maturing; Android first
- DRM/encrypted streams (Widevine) — legal/technical complexity out of scope
- Social features (friends, comments) — personal tool, not a platform

---

## Technical Architecture Notes (for Engineering)

### Plugin Interface (`src/plugins/types.ts`)
```ts
export interface ScraperPlugin {
  id: string;
  name: string;
  baseUrl: string;
  supports: MediaKind[];        // e.g. ["movie", "tv", "anime"]
  search: (q: string, opts: SearchOpts) => Promise<MediaItem[]>;
  details: (id: string) => Promise<MediaDetails>;
  streams: (id: string) => Promise<StreamSource[]>;
  download?: (stream: StreamSource, dest: string, onProgress: (p: number) => void) => Promise<void>;
}

export interface StreamSource {
  url: string;
  quality: string;        // "1080p", "720p", "auto"
  type: "hls" | "mp4" | "dash";
  headers?: Record<string, string>;
  referrer?: string;
  subtitles?: SubtitleTrack[];
}
```

### Download Table (SQLite)
```sql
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
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, downloading, paused, completed, failed, cancelled
  error TEXT,
  quality TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(source, kind, media_id, quality)
);
```

### Tauri Commands (Rust)
- `download_media(url, dest, headers?)` → returns `DownloadId`, emits progress events
- `pause_download(id)`, `resume_download(id)`, `cancel_download(id)`
- `list_downloads()` → `Download[]`
- `open_download_folder(id)` → reveal in file manager

### Android Permissions (`src-tauri/gen/android/AndroidManifest.xml`)
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

### Ant Design Theme Tokens (match current dark theme)
```ts
// src/theme.ts
export const theme = {
  token: {
    colorPrimary: '#f5b13d',
    colorBgBase: '#0d0b0a',
    colorBgContainer: '#171412',
    colorBgElevated: '#221d1a',
    colorBorder: '#2c2622',
    colorText: '#f2ece6',
    colorTextSecondary: '#a59a90',
    borderRadius: 10,
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif',
  },
  components: {
    Button: { controlHeight: 44 },
    Input: { controlHeight: 44 },
    Select: { controlHeight: 44 },
    Card: { paddingCard: 16 },
  },
};
```

---

## Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Streaming sites change HTML/CAPTCHA | High | High | Plugin system isolates breakage; automated smoke test in CI; fallback to manual "open in browser" |
| Legal/takedown risk for scrapers | Medium | High | Personal use only; no distribution of scrapers; user adds own cookies; disclaimer in README |
| Android background download killed by OS | Medium | Medium | Foreground service with notification; WorkManager for Wi-Fi-only scheduling |
| Tauri mobile plugin gaps (SQLite, FS, HTTP) | Low | High | Test each plugin on Android early; fallback to pure-Rust implementations |
| Ant Design bundle size | Low | Medium | Tree-shaking; only import used components; target < 2 MB gzipped JS |

---

## Success Criteria (Definition of Done for v1.0)

- [ ] `pnpm tauri build` produces `.msi` (Windows), `.AppImage`/`.deb` (Linux), `.apk` (Android)
- [ ] Search "attack on titan" returns results from AniList + anime-sama + french-stream
- [ ] Click play on anime-sama stream → video plays in `<video>` with hls.js
- [ ] Click download → MP4 saved to `Downloads/Movyx/`, playable in VLC offline
- [ ] Watchlist add/remove/status persists across restarts
- [ ] Create cinema night → add 3 candidates → share link → guests vote → results shown
- [ ] Settings page: TMDB/RAWG/Football keys + per-plugin toggles work
- [ ] No console errors in devtools; Lighthouse accessibility ≥ 90
- [ ] `pnpm test` passes (unit + integration)