# Movyx v1.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement all P0 features from the PRD: Ant Design migration, plugin system for streaming scrapers (movy.sx, anime-sama.tv, french-stream.net), unified search, stream playback, download engine (Rust), offline cache, Android support, and plugin settings.

**Architecture:** React 19 + TypeScript frontend with Ant Design v5, TanStack Query for state, Tauri 2 (Rust) backend for downloading and native capabilities. Plugin system loads TypeScript scrapers at runtime via dynamic import. SQLite for persistent storage (watchlist, nights, downloads). IndexedDB + Service Worker for streaming cache.

**Tech Stack:** React 19, TypeScript, Vite, Tauri 2, Ant Design 5, TanStack Query v5, React Router v7, hls.js, idb, workbox, SQLite (tauri-plugin-sql), Rust (reqwest, tokio, tauri-plugin-fs, tauri-plugin-http).

**Spec:** `docs/PRD.md`

## Global Constraints

- Node ≥ 20, Rust ≥ 1.78, pnpm ≥ 9
- Ant Design v5 only — no custom CSS for components (only theme tokens)
- All new TypeScript files: strict mode, no `any`, explicit return types
- Tauri commands: snake_case names, camelCase TypeScript wrappers
- Database migrations: additive only, versioned in `src-tauri/src/lib.rs`
- Android: `minSdkVersion 24`, `targetSdkVersion 34`, ARM64 + x86_64 APKs
- Bundle size: JS < 2 MB gzipped, APK < 50 MB
- Accessibility: WCAG 2.1 AA, Lighthouse ≥ 90
- Tests: Vitest unit/integration, Playwright E2E for critical flows

## Review Focus

| Input / Condition | Expected Behavior | Test Location |
|-------------------|-------------------|---------------|
| Scraper site returns CAPTCHA / Cloudflare challenge | Show "Open in browser" fallback button, don't crash | `src/plugins/__tests__/scraper-error.test.ts` |
| Network drops mid-download | Resume from byte offset on retry, no corrupt file | `src-tauri/src/download/__tests__/resume.test.rs` |
| Android OS kills background download | Foreground service persists; notification shows progress; resumes on app reopen | `src-tauri/src/download/__tests__/android-lifecycle.test.rs` |
| Plugin throws at runtime (selector change) | Isolated error toast, other plugins still work, search completes | `src/plugins/__tests__/plugin-isolation.test.ts` |
| User has no API keys configured | Search still works for keyless sources (AniList, plugins); clear CTAs to add keys | `src/pages/__tests__/SearchPage.keys.test.tsx` |

---

### Task 1: Ant Design Migration & Theme Setup

**Files:**
- Create: `src/theme.ts`
- Create: `src/theme/tokens.ts`
- Modify: `src/main.tsx:1-20`
- Modify: `src/styles/theme.css` (delete component styles, keep only CSS variables for non-Ant elements)
- Modify: `src/App.tsx` (wrap with ConfigProvider)
- Test: `src/theme/__tests__/tokens.test.ts`

**Interfaces:**
- Consumes: —
- Produces: `theme` object exported from `src/theme.ts`, `ConfigProvider` in `App.tsx`

- [ ] **Step 1: Write failing test for theme tokens**

```ts
// src/theme/__tests__/tokens.test.ts
import { tokens } from '../tokens';
test('tokens match PRD dark theme values', () => {
  expect(tokens.colorPrimary).toBe('#f5b13d');
  expect(tokens.colorBgBase).toBe('#0d0b0a');
  expect(tokens.colorBgContainer).toBe('#171412');
  expect(tokens.borderRadius).toBe(10);
  expect(tokens.fontFamily).toContain('system-ui');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/theme/__tests__/tokens.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Install Ant Design and create theme files**

```bash
pnpm add antd @ant-design/icons @ant-design/cssinjs
```

Create `src/theme/tokens.ts` with exact token values from PRD.
Create `src/theme.ts` exporting `theme` object for `ConfigProvider`.
Update `src/main.tsx` to import theme CSS reset from Ant Design.
Update `src/App.tsx` to wrap `<App />` with `<ConfigProvider theme={theme}>`.
Delete component styles (`.btn`, `.card`, `.panel`, `.nav`, `.grid`, `.scroller`, `.chip`, `.badge`, `.match`, etc.) from `src/styles/theme.css` — keep only `:root` CSS variables for non-Ant elements (scrollbar, focus-visible, print).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/theme/__tests__/tokens.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/theme src/main.tsx src/App.tsx src/styles/theme.css
git commit -m "feat: add Ant Design theme tokens and ConfigProvider"
```

---

### Task 2: Replace Core Layout & Navigation with Ant Design Components

**Files:**
- Modify: `src/components/Nav.tsx` (replace with Ant Design `Layout`, `Menu`)
- Modify: `src/components/Layout.tsx` (new — Ant Design `Layout` with `Sider`, `Content`)
- Modify: `src/App.tsx` (use new Layout)
- Modify: `src/styles/theme.css` (remove `.shell`, `.content`, `.nav`, `.nav__*`)
- Test: `src/components/__tests__/Nav.test.tsx`, `src/components/__tests__/Layout.test.tsx`

**Interfaces:**
- Consumes: `theme` from Task 1
- Produces: `Layout` component, `Nav` component using Ant Design

- [ ] **Step 1: Write failing tests for Layout and Nav**

```tsx
// src/components/__tests__/Layout.test.tsx
import { Layout } from '../Layout';
test('renders Sider and Content with correct classes', () => {
  render(<Layout><Layout.Sider /> <Layout.Content>test</Layout.Content></Layout>);
  expect(screen.getByText('test')).toBeInTheDocument();
});

// src/components/__tests__/Nav.test.tsx
import { Nav } from '../Nav';
test('renders menu items with correct routes', () => {
  renderWithRouter(<Nav />);
  expect(screen.getByRole('menuitem', { name: /recherche/i })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: /watchlist/i })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/__tests__/Layout.test.tsx src/components/__tests__/Nav.test.tsx`
Expected: FAIL — components not updated

- [ ] **Step 3: Implement Layout and Nav with Ant Design**

`src/components/Layout.tsx`: Use `Layout`, `Sider`, `Content` from Ant Design. Sider collapsible on mobile (Drawer). `trigger` prop for hamburger.
`src/components/Nav.tsx`: Use `Menu` with `mode="inline"`, `theme="dark"`, `items` array from routes. `selectedKeys` from `useLocation()`. `onClick` navigates.
Update `src/App.tsx` to use new `Layout` and `Nav`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/__tests__/Layout.test.tsx src/components/__tests__/Nav.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/Layout.tsx src/components/Nav.tsx src/App.tsx src/styles/theme.css
git commit -m "feat: migrate Layout and Nav to Ant Design"
```

---

### Task 3: Migrate Pages to Ant Design Components (Home, Search, Watchlist, Nights, Settings, Title)

**Files:**
- Modify: `src/pages/HomePage.tsx`
- Modify: `src/pages/SearchPage.tsx`
- Modify: `src/pages/WatchlistPage.tsx`
- Modify: `src/pages/NightsPage.tsx`
- Modify: `src/pages/NightDetailPage.tsx`
- Modify: `src/pages/SettingsPage.tsx`
- Modify: `src/pages/TitlePage.tsx`
- Modify: `src/pages/FootballPage.tsx`
- Test: `src/pages/__tests__/HomePage.antd.test.tsx`, `src/pages/__tests__/SearchPage.antd.test.tsx`, etc. (one per page)

**Interfaces:**
- Consumes: Ant Design components (`Card`, `Grid`, `Row`, `Col`, `Space`, `Typography`, `Button`, `Input`, `Select`, `Tabs`, `Table`, `Modal`, `Tag`, `Badge`, `Avatar`, `Spin`, `Skeleton`, `Empty`, `Result`, `Divider`, `List`, `Pagination`, `Rate`, `Slider`, `Switch`, `Collapse`, `Alert`, `Popover`, `Tooltip`, `Drawer`, `Affix`, `BackTop`, `Anchor`)
- Produces: Updated page components using Ant Design

- [ ] **Step 1: Write failing snapshot/render tests for each page**

```tsx
// Example for HomePage
test('renders sections with Ant Design Card and Grid', () => {
  renderWithProviders(<HomePage />);
  expect(screen.getByRole('heading', { name: /tendances films/i })).toBeInTheDocument();
  expect(screen.getByRole('list')).toBeInTheDocument(); // Grid/List
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/pages/__tests__/*.antd.test.tsx`
Expected: FAIL — pages still use custom CSS classes

- [ ] **Step 3: Migrate each page component**

Systematic replacement:
- `.section` → `<Card>` or `<div>` with `Space` vertical
- `.grid` / `.scroller` → `<Row gutter={[16, 16]}>` + `<Col xs={24} sm={12} md={8} lg={6}>` or `<List grid={{...}}>`
- `.card` → `<Card>` with `cover`, `meta`, `actions`
- `.btn` → `<Button>` with `type`, `size`, `danger`, `ghost`
- `.chip` → `<Tag checkable>` or `<Segmented>` for filters
- `.panel` → `<Card>` or `<div>` with `style={{ background: 'var(--bg-raised)' }}`
- `.muted` → `<Typography.Text type="secondary">`
- `.badge` → `<Tag color="default">`
- `.row` / `.stack` → `<Space direction="horizontal/vertical">`
- Form inputs → `<Input>`, `<Input.Search>`, `<Select>`, `<DatePicker>`, `<TimePicker>`
- Modal dialogs → `<Modal>`
- Tables (watchlist, football) → `<Table>` with `pagination`, `sorter`
- Tabs (watchlist status) → `<Tabs>`
- Progress/select/rating → `<Slider>`, `<Rate>`, `<Select>`
- Loading → `<Spin>` / `<Skeleton>`
- Empty states → `<Empty>`
- Notifications → `message.success/error/info` from Ant Design

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/pages/__tests__/*.antd.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/*.tsx src/styles/theme.css
git commit -m "feat: migrate all pages to Ant Design components"
```

---

### Task 4: Plugin System Infrastructure

**Files:**
- Create: `src/plugins/types.ts`
- Create: `src/plugins/registry.ts`
- Create: `src/plugins/loader.ts`
- Create: `src/plugins/__tests__/registry.test.ts`
- Create: `src/plugins/__tests__/loader.test.ts`
- Modify: `src/media/search.ts` (integrate plugin search)
- Modify: `src/media/types.ts` (add `Source` values for plugins)

**Interfaces:**
- Consumes: `MediaItem`, `MediaDetails`, `MediaKind`, `Source` from `src/media/types.ts`
- Produces: `ScraperPlugin` interface, `registry` (Map<string, ScraperPlugin>), `loadPlugins()` function

- [ ] **Step 1: Write failing tests for registry and loader**

```ts
// src/plugins/__tests__/registry.test.ts
import { registerPlugin, getPlugin, getAllPlugins } from '../registry';
import type { ScraperPlugin } from '../types';

const mockPlugin: ScraperPlugin = {
  id: 'test',
  name: 'Test',
  baseUrl: 'https://test.com',
  supports: ['movie'],
  search: async () => [],
  details: async () => ({} as any),
  streams: async () => [],
};

test('registers and retrieves plugin', () => {
  registerPlugin(mockPlugin);
  expect(getPlugin('test')).toEqual(mockPlugin);
  expect(getAllPlugins()).toContainEqual(mockPlugin);
});

// src/plugins/__tests__/loader.test.ts
import { loadPlugins } from '../loader';
test('loads plugins from src/plugins/implementations/*.ts', async () => {
  const plugins = await loadPlugins();
  expect(plugins.size).toBeGreaterThan(0);
  expect(plugins.has('movySx')).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/plugins/__tests__/registry.test.ts src/plugins/__tests__/loader.test.ts`
Expected: FAIL — modules don't exist

- [ ] **Step 3: Implement plugin types, registry, and loader**

`src/plugins/types.ts`: Define `ScraperPlugin`, `StreamSource`, `SubtitleTrack`, `SearchOpts` interfaces exactly as in PRD.
`src/plugins/registry.ts`: `Map<string, ScraperPlugin>` with `registerPlugin`, `getPlugin`, `getAllPlugins`, `getPluginsForKind(kind)`.
`src/plugins/loader.ts`: Dynamic import `import.meta.glob('./implementations/*.ts', { eager: true })`, instantiate each default export, register.
Update `src/media/types.ts`: Add `"movySx" | "animeSama" | "frenchStream"` to `Source` type.
Update `src/media/search.ts`: In `searchAll`, after official sources, call `getPluginsForKind` for each kind, run plugin searches in parallel, merge results.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/plugins/__tests__/registry.test.ts src/plugins/__tests__/loader.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/plugins/types.ts src/plugins/registry.ts src/plugins/loader.ts src/media/search.ts src/media/types.ts
git commit -m "feat: add plugin system infrastructure"
```

---

### Task 5: Implement Built-in Scraper Plugins (movy.sx, anime-sama.tv, french-stream.net)

**Files:**
- Create: `src/plugins/implementations/movySx.ts`
- Create: `src/plugins/implementations/animeSama.ts`
- Create: `src/plugins/implementations/frenchStream.ts`
- Create: `src/plugins/implementations/__tests__/movySx.test.ts`
- Create: `src/plugins/implementations/__tests__/animeSama.test.ts`
- Create: `src/plugins/implementations/__tests__/frenchStream.test.ts`
- Create: `src/plugins/http.ts` (shared fetch with timeout, headers, cookie jar)

**Interfaces:**
- Consumes: `ScraperPlugin` interface, `MediaItem`, `MediaDetails`, `StreamSource` from Task 4
- Produces: Three plugin implementations exporting default `ScraperPlugin`

- [ ] **Step 1: Write failing tests for each plugin (mocked HTML)**

```ts
// src/plugins/implementations/__tests__/movySx.test.ts
import { movySx } from '../movySx';
import { vi } from 'vitest';

test('search returns MediaItem[] from HTML', async () => {
  const html = `<div class="film"><a href="/film/123"><img data-src="poster.jpg" /><h3>Matrix</h3></a></div>`;
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, text: () => Promise.resolve(html) } as any);
  const results = await movySx.search('matrix', {});
  expect(results.length).toBeGreaterThan(0);
  expect(results[0].title).toBe('Matrix');
  expect(results[0].source).toBe('movySx');
});

test('streams returns playable HLS/MP4 URLs', async () => {
  const html = `<iframe src="https://player.example.com/embed/abc123"></iframe>`;
  vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, text: () => Promise.resolve(html) } as any);
  const streams = await movySx.streams('123');
  expect(streams.length).toBeGreaterThan(0);
  expect(streams[0].type).toMatch(/hls|mp4/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/plugins/implementations/__tests__/*.test.ts`
Expected: FAIL — plugins not implemented

- [ ] **Step 3: Implement each scraper plugin**

Shared `src/plugins/http.ts`: Wrapper around `@tauri-apps/plugin-http` with:
- 15s timeout
- Rotating User-Agent pool
- Cookie jar (in-memory, per-plugin)
- Retry with exponential backoff (3 attempts)
- Rate limiter (1 req/2s per domain)

`movySx.ts`:
- `baseUrl: 'https://movy.sx'`
- `search`: Parse listing page (`.film` / `.movie` cards), extract title, year, poster, link → `id` from URL
- `details`: Fetch detail page, extract genres, overview, seasons/episodes list
- `streams`: Follow episode/movie link → find iframe/player → extract m3u8 or mp4 URL (may need to decode packed JS)
- Handle Cloudflare: if challenge detected, return empty streams + error flag for "open in browser"

`animeSama.ts`:
- `baseUrl: 'https://anime-sama.tv'`
- Similar structure; anime-sama uses custom player with multiple hosts (Filemoon, StreamWish, etc.)
- `streams`: Return multiple `StreamSource` per host with quality labels

`frenchStream.ts`:
- `baseUrl: 'https://french-stream.net'` (or current mirror)
- Movie/TV focus; similar iframe extraction

Each plugin exports `default` satisfying `ScraperPlugin`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/plugins/implementations/__tests__/*.test.ts`
Expected: PASS (with mocked HTML)

- [ ] **Step 5: Commit**

```bash
git add src/plugins/implementations/*.ts src/plugins/http.ts
git commit -m "feat: add built-in scraper plugins for movy.sx, anime-sama.tv, french-stream.net"
```

---

### Task 6: Unified Search Integration & TitlePage Sources Tab

**Files:**
- Modify: `src/media/search.ts` (already updated in Task 4, verify)
- Modify: `src/pages/TitlePage.tsx` (add Sources tab with streams)
- Modify: `src/pages/SearchPage.tsx` (ensure plugin results render)
- Create: `src/components/StreamSources.tsx` (new component for TitlePage)
- Create: `src/components/StreamSources.test.tsx`
- Test: `src/pages/__tests__/TitlePage.streams.test.tsx`

**Interfaces:**
- Consumes: `ScraperPlugin`, `StreamSource` from Task 4; `useQuery` from TanStack Query
- Produces: `StreamSources` component, updated `TitlePage` with tab

- [ ] **Step 1: Write failing test for StreamSources component**

```tsx
// src/components/StreamSources.test.tsx
import { StreamSources } from './StreamSources';
const mockStreams: StreamSource[] = [
  { url: 'https://example.com/video.m3u8', quality: '1080p', type: 'hls', headers: { Referer: '...' } },
  { url: 'https://example.com/video.mp4', quality: '720p', type: 'mp4' },
];

test('renders play and download buttons per stream', () => {
  render(<StreamSources streams={mockStreams} mediaId="123" source="movySx" kind="movie" />);
  expect(screen.getByRole('button', { name: /lire 1080p/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /télécharger 720p/i })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/StreamSources.test.tsx`
Expected: FAIL — component doesn't exist

- [ ] **Step 3: Implement StreamSources and integrate in TitlePage**

`src/components/StreamSources.tsx`:
- Tabs per source (movySx, animeSama, frenchStream)
- Each stream: quality badge, play button (opens video modal), download button (calls Tauri download command)
- Video modal: `<video>` with `hls.js` for HLS, native for MP4. Pass headers via `video.crossOrigin = 'anonymous'` and `fetch` with credentials? Note: CORS may block — Tauri HTTP plugin can proxy.

`src/pages/TitlePage.tsx`:
- Add "Sources" tab next to "Details" / "Where to Watch"
- Fetch streams via `useQuery` calling plugin `streams(id)` on mount
- Show loading skeleton, error toast if all plugins fail

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/StreamSources.test.tsx src/pages/__tests__/TitlePage.streams.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/StreamSources.tsx src/pages/TitlePage.tsx src/pages/SearchPage.tsx
git commit -m "feat: add Sources tab with stream playback and download buttons"
```

---

### Task 7: Video Playback Component with HLS Support

**Files:**
- Create: `src/components/VideoPlayer.tsx`
- Create: `src/components/VideoPlayer.test.tsx`
- Create: `src/components/VideoModal.tsx` (wrapper with fullscreen, controls)
- Modify: `package.json` (add `hls.js`)

**Interfaces:**
- Consumes: `StreamSource` from Task 4
- Produces: `VideoPlayer` component (handles HLS/MP4), `VideoModal` component

- [ ] **Step 1: Write failing test for VideoPlayer**

```tsx
// src/components/VideoPlayer.test.tsx
import { VideoPlayer } from './VideoPlayer';

test('initializes hls.js for m3u8 source', () => {
  const { container } = render(<VideoPlayer source={{ url: 'test.m3u8', type: 'hls', quality: '1080p' }} />);
  const video = container.querySelector('video');
  expect(video).toBeInTheDocument();
  // hls.js attaches to video element
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/VideoPlayer.test.tsx`
Expected: FAIL

- [ ] **Step 3: Install hls.js and implement VideoPlayer**

```bash
pnpm add hls.js
pnpm add -D @types/hls.js
```

`VideoPlayer.tsx`:
- Props: `source: StreamSource`, `autoPlay?`, `onError?`, `onEnded?`
- `useEffect`: if `type === 'hls'` and `Hls.isSupported()`, create `Hls` instance, `loadSource`, `attachMedia`, handle `MANIFEST_PARSED` → `play()`.
- If `type === 'mp4'`, set `src` directly.
- Apply headers: for HLS, use `hls.config.xhrSetup` to add headers; for MP4, may need Tauri proxy (see Task 8).
- Cleanup: `hls.destroy()` on unmount.

`VideoModal.tsx`: Ant Design `Modal` with `VideoPlayer`, fullscreen button, keyboard shortcuts (Space=play/pause, ArrowLeft/Right=seek, F=fullscreen).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/VideoPlayer.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/VideoPlayer.tsx src/components/VideoModal.tsx package.json
git commit -m "feat: add VideoPlayer with HLS support via hls.js"
```

---

### Task 8: Tauri Download Engine (Rust)

**Files:**
- Create: `src-tauri/src/download/mod.rs`
- Create: `src-tauri/src/download/manager.rs`
- Create: `src-tauri/src/download/progress.rs`
- Create: `src-tauri/src/download/__tests__/resume.test.rs`
- Create: `src-tauri/src/download/__tests__/checksum.test.rs`
- Modify: `src-tauri/src/lib.rs` (register commands, add `downloads` table migration)
- Modify: `src-tauri/Cargo.toml` (add `reqwest`, `tokio`, `sha2`, `tauri-plugin-fs`, `tauri-plugin-notification`)

**Interfaces:**
- Consumes: `tauri::AppHandle`, `tauri_plugin_sql::Db`, `tauri_plugin_fs::Fs`, `tauri_plugin_notification::Notification`
- Produces: Tauri commands:
  - `download_media(url, dest, headers?, referrer?)` → `DownloadId`
  - `pause_download(id)`, `resume_download(id)`, `cancel_download(id)`
  - `list_downloads()` → `Vec<Download>`
  - `open_download_folder(id)` → `()`

- [ ] **Step 1: Write failing Rust tests**

```rust
// src-tauri/src/download/__tests__/resume.test.rs
#[tokio::test]
async fn test_resume_download() {
    let manager = DownloadManager::new(temp_dir());
    let id = manager.start("https://httpbin.org/range/1024", dest, None).await.unwrap();
    manager.pause(id).await.unwrap();
    // Simulate partial file
    tokio::fs::write(&dest, vec![0u8; 512]).await.unwrap();
    manager.resume(id).await.unwrap();
    let final_size = tokio::fs::metadata(&dest).await.unwrap().len();
    assert_eq!(final_size, 1024);
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd src-tauri && cargo test download::`
Expected: FAIL — module doesn't exist

- [ ] **Step 3: Add dependencies and implement download engine**

`Cargo.toml` additions:
```toml
reqwest = { version = "0.12", features = ["json", "stream", "gzip", "brotli", "rustls-tls"] }
tokio = { version = "1", features = ["fs", "io-util", "time", "sync", "macros"] }
sha2 = "0.10"
tauri-plugin-fs = "2"
tauri-plugin-notification = "2"
bytes = "1"
futures = "0.3"
```

`src-tauri/src/lib.rs` migration v2:
```sql
CREATE TABLE downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL, kind TEXT NOT NULL, media_id TEXT NOT NULL,
  title TEXT NOT NULL, stream_url TEXT NOT NULL, local_path TEXT NOT NULL,
  total_bytes INTEGER, downloaded_bytes INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, downloading, paused, completed, failed, cancelled
  error TEXT, quality TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(source, kind, media_id, quality)
);
```

`manager.rs`: `DownloadManager` with `DashMap<DownloadId, DownloadTask>`. Each task: `reqwest::Client`, stream response to file with `Range` header for resume. Emit progress via Tauri `AppHandle::emit("download-progress", ProgressEvent)`. On completion: update DB status, send notification.

`commands.rs` (inline in `mod.rs`): Tauri command handlers calling manager.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd src-tauri && cargo test download::`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/download src-tauri/src/lib.rs src-tauri/Cargo.toml
git commit -m "feat: add Tauri download engine with resume and progress"
```

---

### Task 9: TypeScript Download API & Downloads Page

**Files:**
- Create: `src/api/download.ts` (Tauri command wrappers)
- Create: `src/pages/DownloadsPage.tsx`
- Create: `src/pages/DownloadsPage.test.tsx`
- Modify: `src/components/Nav.tsx` (add Downloads menu item)
- Modify: `src/App.tsx` (add `/downloads` route)
- Modify: `src/components/StreamSources.tsx` (wire download button to API)

**Interfaces:**
- Consumes: Tauri commands from Task 8, `StreamSource` from Task 4
- Produces: `download.ts` API, `DownloadsPage` component

- [ ] **Step 1: Write failing tests**

```ts
// src/api/__tests__/download.test.ts
import { downloadMedia, listDownloads } from '../download';
test('downloadMedia returns DownloadId', async () => {
  const id = await downloadMedia('https://example.com/video.mp4', 'test.mp4', {});
  expect(typeof id).toBe('number');
});
```

```tsx
// src/pages/DownloadsPage.test.tsx
test('renders download list with progress bars', () => {
  renderWithProviders(<DownloadsPage />);
  expect(screen.getByRole('heading', { name: /téléchargements/i })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/api/__tests__/download.test.ts src/pages/DownloadsPage.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement download API and DownloadsPage**

`src/api/download.ts`:
```ts
import { invoke } from '@tauri-apps/api/core';

export interface Download {
  id: number;
  source: string; kind: string; mediaId: string;
  title: string; localPath: string;
  totalBytes: number | null; downloadedBytes: number;
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'cancelled';
  error: string | null; quality: string;
}

export const downloadMedia = (url: string, dest: string, headers?: Record<string, string>) =>
  invoke<number>('download_media', { url, dest, headers });

export const pauseDownload = (id: number) => invoke('pause_download', { id });
export const resumeDownload = (id: number) => invoke('resume_download', { id });
export const cancelDownload = (id: number) => invoke('cancel_download', { id });
export const listDownloads = () => invoke<Download[]>('list_downloads');
export const openDownloadFolder = (id: number) => invoke('open_download_folder', { id });
```

`src/pages/DownloadsPage.tsx`: Ant Design `Table` with columns: Title, Quality, Progress (Progress bar), Status (Tag), Actions (Pause/Resume/Cancel/Open folder). Real-time updates via `useQuery` polling + Tauri event listener `download-progress`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/api/__tests__/download.test.ts src/pages/DownloadsPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/api/download.ts src/pages/DownloadsPage.tsx src/components/Nav.tsx src/App.tsx src/components/StreamSources.tsx
git commit -m "feat: add TypeScript download API and Downloads page"
```

---

### Task 10: Offline Cache (IndexedDB + Service Worker)

**Files:**
- Create: `src/cache/db.ts` (IndexedDB wrapper via `idb`)
- Create: `src/cache/sw.ts` (Workbox service worker registration)
- Create: `src/cache/__tests__/db.test.ts`
- Modify: `vite.config.ts` (add `vite-plugin-pwa`)
- Modify: `src/main.tsx` (register SW in production)
- Modify: `package.json` (add `idb`, `vite-plugin-pwa`, `workbox-window`)

**Interfaces:**
- Consumes: `StreamSource` from Task 4
- Produces: `cacheDB` (IndexedDB), SW registration, `cacheStream(stream)` function

- [ ] **Step 1: Write failing tests**

```ts
// src/cache/__tests__/db.test.ts
import { cacheDB } from '../db';
test('stores and retrieves stream segments', async () => {
  await cacheDB.put('streams', { url: 'test.ts', data: new Uint8Array([1,2,3]) });
  const entry = await cacheDB.get('streams', 'test.ts');
  expect(entry?.data).toEqual(new Uint8Array([1,2,3]));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/cache/__tests__/db.test.ts`
Expected: FAIL

- [ ] **Step 3: Install dependencies and implement cache**

```bash
pnpm add idb workbox-window
pnpm add -D vite-plugin-pwa
```

`vite.config.ts`: Add `VitePWA({ registerType: 'autoUpdate', workbox: { maximumFileSizeToCacheInBytes: 50 * 1024 * 1024, runtimeCaching: [...] } })`.

`src/cache/db.ts`: `idb.openDB('movyx-cache', 1, { upgrade(db) { db.createObjectStore('streams'); db.createObjectStore('manifests'); } })`. Helper `cacheStream(url, headers?)` fetches via Tauri HTTP, stores segments in IndexedDB.

`src/cache/sw.ts`: `if ('serviceWorker' in navigator) { Workbox.register('/sw.js') }`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/cache/__tests__/db.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/cache vite.config.ts src/main.tsx package.json
git commit -m "feat: add offline cache with IndexedDB and Service Worker"
```

---

### Task 11: Android Support Configuration

**Files:**
- Modify: `src-tauri/tauri.conf.json` (add `bundle.mobile` config)
- Modify: `src-tauri/Cargo.toml` (ensure mobile features)
- Create: `src-tauri/gen/android/AndroidManifest.xml` (permissions, foreground service)
- Create: `src-tauri/gen/android/res/values/strings.xml`
- Create: `src-tauri/gen/android/res/drawable/` (icons)
- Modify: `.github/workflows/android.yml` (CI for APK build)
- Test: `cd src-tauri && cargo tauri android build` (manual verification)

**Interfaces:**
- Consumes: Tauri mobile plugins (fs, http, sql, notification, dialog)
- Produces: Signed APK for ARM64 and x86_64

- [ ] **Step 1: Configure tauri.conf.json for Android**

```json
{
  "bundle": {
    "mobile": {
      "android": {
        "minSdkVersion": 24,
        "targetSdkVersion": 34,
        "versionCode": 1,
        "versionName": "0.1.0",
        "permissions": [
          "INTERNET",
          "FOREGROUND_SERVICE",
          "FOREGROUND_SERVICE_DATA_SYNC",
          "POST_NOTIFICATIONS",
          "WRITE_EXTERNAL_STORAGE",
          "READ_EXTERNAL_STORAGE"
        ]
      }
    }
  }
}
```

- [ ] **Step 2: Create AndroidManifest.xml with foreground service**

```xml
<service
  android:name=".DownloadForegroundService"
  android:foregroundServiceType="dataSync"
  android:exported="false" />
```

- [ ] **Step 3: Add icons and strings**

Generate adaptive icons for all densities (mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi).

- [ ] **Step 4: Create CI workflow for Android build**

`.github/workflows/android.yml`: Ubuntu latest, setup Java 21, Android SDK, Rust, pnpm, `tauri android build`.

- [ ] **Step 5: Manual verification**

Run: `cd src-tauri && cargo tauri android build --target aarch64-linux-android`
Verify APK installs on emulator/device. Test search, watchlist, settings, download.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/tauri.conf.json src-tauri/gen/android .github/workflows/android.yml
git commit -m "feat: add Android build configuration and CI"
```

---

### Task 12: Plugin Settings UI & Credential Management

**Files:**
- Modify: `src/pages/SettingsPage.tsx` (add Plugins tab)
- Modify: `src/lib/settings.ts` (extend Settings interface for plugins)
- Create: `src/components/PluginSettings.tsx`
- Create: `src/components/PluginSettings.test.tsx`
- Create: `src/plugins/credentials.ts` (encrypted storage via Tauri secure-store or SQLCipher)

**Interfaces:**
- Consumes: `Settings` from `src/lib/settings.ts`, `ScraperPlugin` from Task 4
- Produces: Plugin settings UI, encrypted credential storage

- [ ] **Step 1: Write failing tests**

```tsx
// src/components/PluginSettings.test.tsx
import { PluginSettings } from './PluginSettings';
test('shows toggle per plugin and credential inputs', () => {
  renderWithProviders(<PluginSettings />);
  expect(screen.getByRole('switch', { name: /movy.sx/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/cookie/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/PluginSettings.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement plugin settings and credentials**

`src/lib/settings.ts`: Extend `Settings` with `plugins: Record<string, PluginConfig>` where `PluginConfig = { enabled: boolean; credentials?: Record<string, string>; customHeaders?: Record<string, string> }`.

`src/plugins/credentials.ts`: Tauri command `save_plugin_credentials(pluginId, credentials)` / `load_plugin_credentials(pluginId)` using `tauri-plugin-store` with encryption (or SQLCipher via `tauri-plugin-sql` with `sqlcipher` feature).

`src/components/PluginSettings.tsx`: Ant Design `Collapse` per plugin. Each panel: `Switch` for enabled, `Input.Password` for cookies/tokens, `Input.TextArea` for custom headers (JSON). Save via `useSettings().save()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/PluginSettings.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/SettingsPage.tsx src/lib/settings.ts src/components/PluginSettings.tsx src/plugins/credentials.ts
git commit -m "feat: add plugin settings UI and encrypted credential storage"
```

---

### Task 13: Error Handling, Toasts, and "Open in Browser" Fallback

**Files:**
- Create: `src/components/ErrorBoundary.tsx`
- Create: `src/lib/toast.ts` (Ant Design `message` wrapper)
- Modify: `src/plugins/loader.ts` (wrap plugin calls in try/catch, emit toast on error)
- Modify: `src/components/StreamSources.tsx` (add "Open in browser" button when streams fail)
- Test: `src/lib/__tests__/toast.test.ts`, `src/components/__tests__/ErrorBoundary.test.tsx`

**Interfaces:**
- Consumes: Ant Design `message`, `notification`
- Produces: Global error handling, user-facing toasts

- [ ] **Step 1: Write failing tests**

```ts
// src/lib/__tests__/toast.test.ts
import { toast } from '../toast';
test('shows success/error/info toasts', () => {
  toast.success('OK');
  toast.error('Fail');
  // message API called
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/lib/__tests__/toast.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement error handling**

`src/lib/toast.ts`: Export `toast = { success, error, info, warning, loading }` using `message` from Ant Design.

`src/components/ErrorBoundary.tsx`: Class component catching render errors, showing `Result` component with retry button.

`src/plugins/loader.ts`: In `searchAll`, wrap each plugin call in try/catch. On error: `toast.error(\`Plugin \${name} failed: \${message}\`)`. Return empty results + error flag.

`src/components/StreamSources.tsx`: If `streams.length === 0` and plugin has `baseUrl`, show `<Button onClick={() => openExternal(baseUrl + detailPath)}>Ouvrir dans le navigateur</Button>`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/lib/__tests__/toast.test.ts src/components/__tests__/ErrorBoundary.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/ErrorBoundary.tsx src/lib/toast.ts src/plugins/loader.ts src/components/StreamSources.tsx
git commit -m "feat: add global error handling, toasts, and browser fallback"
```

---

### Task 14: End-to-End Tests (Playwright)

**Files:**
- Create: `e2e/search.spec.ts`
- Create: `e2e/watchlist.spec.ts`
- Create: `e2e/cinema-night.spec.ts`
- Create: `e2e/download.spec.ts`
- Create: `e2e/android.spec.ts` (run on emulator)
- Modify: `package.json` (add Playwright, test scripts)

**Interfaces:**
- Consumes: Built app (`pnpm tauri build`), running backend
- Produces: E2E test suite for critical flows

- [ ] **Step 1: Install Playwright and write first test**

```bash
pnpm add -D @playwright/test playwright
pnpm playwright install chromium
```

`e2e/search.spec.ts`:
```ts
import { test, expect } from '@playwright/test';

test('search returns results from multiple sources', async ({ page }) => {
  await page.goto('http://localhost:1420');
  await page.fill('input[type="search"]', 'matrix');
  await page.waitForSelector('.ant-card', { timeout: 10000 });
  const cards = await page.$$('.ant-card');
  expect(cards.length).toBeGreaterThan(3);
  // Verify at least 2 different sources
  const sources = await page.$$eval('.ant-card', els => els.map(e => e.getAttribute('data-source')));
  const unique = new Set(sources);
  expect(unique.size).toBeGreaterThanOrEqual(2);
});
```

- [ ] **Step 2: Run E2E tests against dev server**

Run: `pnpm tauri dev` (in background) → `pnpm playwright test e2e/search.spec.ts`
Expected: PASS

- [ ] **Step 3: Write remaining E2E tests**

`watchlist.spec.ts`: Add → change status → rate → remove.
`cinema-night.spec.ts`: Create night → add candidates → vote → results.
`download.spec.ts`: Click download → wait for completion → verify file exists → play offline.
`android.spec.ts`: Same flows on Android emulator (requires CI setup).

- [ ] **Step 4: Run full E2E suite**

Run: `pnpm playwright test`
Expected: All PASS

- [ ] **Step 5: Commit**

```bash
git add e2e package.json
git commit -m "feat: add Playwright E2E tests for critical flows"
```

---

### Task 15: Polish, Accessibility, and Release Build

**Files:**
- Modify: `src/styles/theme.css` (final cleanup, scrollbar, focus-visible)
- Modify: `src-tauri/tauri.conf.json` (final version, signing config placeholders)
- Create: `RELEASE_CHECKLIST.md`
- Test: `pnpm test`, `pnpm tauri build` (all targets)

**Interfaces:**
- Consumes: All previous tasks
- Produces: Production-ready binaries

- [ ] **Step 1: Run full test suite**

Run: `pnpm test && pnpm playwright test`
Expected: All PASS

- [ ] **Step 2: Build for all desktop targets**

Run: `pnpm tauri build --target x86_64-pc-windows-msvc --target x86_64-unknown-linux-gnu --target aarch64-unknown-linux-gnu`
Verify: `.msi`, `.AppImage`, `.deb` created.

- [ ] **Step 3: Build Android APK**

Run: `cd src-tauri && cargo tauri android build --target aarch64-linux-android --target x86_64-linux-android`
Verify: `.apk` created, installs on device.

- [ ] **Step 4: Lighthouse audit**

Run dev server, open in Chrome, Lighthouse: Performance ≥ 70, Accessibility ≥ 90, Best Practices ≥ 90, SEO ≥ 90.

- [ ] **Step 5: Create release checklist and commit**

`RELEASE_CHECKLIST.md` with all verification steps.

```bash
git add RELEASE_CHECKLIST.md src-tauri/tauri.conf.json
git commit -m "chore: finalize v1.0 release configuration"
git tag v1.0.0
```

---

## Summary

| Task | Area | Est. Effort |
|------|------|-------------|
| 1 | Theme & ConfigProvider | 0.5 day |
| 2 | Layout & Nav | 0.5 day |
| 3 | Page Migration (8 pages) | 2 days |
| 4 | Plugin System Core | 1 day |
| 5 | 3 Scraper Plugins | 2 days |
| 6 | Search Integration & Sources Tab | 1 day |
| 7 | Video Player (HLS) | 1 day |
| 8 | Rust Download Engine | 2 days |
| 9 | TS Download API & Page | 1 day |
| 10 | Offline Cache (IDB + SW) | 1 day |
| 11 | Android Config & CI | 1 day |
| 12 | Plugin Settings UI | 0.5 day |
| 13 | Error Handling & Fallbacks | 0.5 day |
| 14 | E2E Tests | 1 day |
| 15 | Polish & Release | 1 day |
| **Total** | | **~16 days** |

---

**Plan complete and saved to `docs/superpowers/plans/2026-12-16-movyx-v1-implementation.md`. Please review the plan. Which execution approach would you prefer?**

- **Subagent-driven** - A fresh subagent implements each task and a fresh reviewer checks it before the next one starts, then a whole-branch review at the end. Most thorough; costs a fresh context per task and per review.
- **Native** - I implement every task myself in this session, the way this harness runs work, then one fresh reviewer on the most capable model checks the whole branch. Cheapest and fastest; no independent review until the end. Runs well with a mid-tier session model, since the plan carries the design.

**For this plan I recommend Subagent-driven, because the tasks have strong interface dependencies (Tasks 4→5→6→7→9, Tasks 8→9, Tasks 10→7) and a shipped mistake in the download engine or scraper plugins would require significant rework. Does the plan capture what you want, and which approach should we use?**