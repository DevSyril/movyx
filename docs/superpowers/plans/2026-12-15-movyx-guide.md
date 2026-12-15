# Movyx (version guide) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the generated Tauri template into Movyx: unified search, title pages with legal "where to watch", local watchlist, movie nights with votes and `.ics` export, football follow-up, home dashboard — desktop and Android.

**Architecture:** React front end does everything (approach A of the spec): API adapters in TS call public APIs through `@tauri-apps/plugin-http`, data lives in SQLite through `@tauri-apps/plugin-sql` (migrations declared in Rust), settings in `@tauri-apps/plugin-store`. Each source has an adapter converting to a shared `MediaItem` model; pure logic (adapters' mapping, vote tally, ICS, progress) is unit-tested with Vitest.

**Tech Stack:** Tauri 2, React 19, TypeScript, Vite, react-router 7, @tanstack/react-query 5, Vitest + @testing-library/react + jsdom, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-15-movyx-guide-design.md`

## Global Constraints

- No video playback, no download, no scraping: only TMDB, AniList, RAWG, football-data.org APIs.
- No backend, no account. All user data local (SQLite + store).
- API keys are entered by the user in Réglages; never hard-code a key.
- Region for "où regarder" defaults to `FR`.
- TMDB attribution visible (Réglages page + title page): "Données fournies par TMDB. Disponibilités : JustWatch."
- Every plugin used must support Android (http, sql, store, notification, dialog, fs, opener).
- UI language: French. Dark theme. Usable by touch (tap targets ≥ 44px); bottom tab bar under 768px width, sidebar above.
- Source without key: its section shows "Ajoute ta clé <Source> dans les Réglages" with a link to `/settings`, never an error.

## Review Focus

1. **Invalid/expired API key (HTTP 401)** → show "Clé <Source> invalide" with link to Réglages, not a blank screen. Test in Task 3 (`throws ApiKeyError on 401`) and Task 5 (`SearchPage shows key message`).
2. **Network offline / timeout** → error message with "Réessayer"; other sources' search results still display. Test in Task 5 (`one failing source does not hide others`).
3. **Title with no FR providers** → "Pas disponible en streaming en France pour le moment". Test in Task 3 (`providers empty when FR missing`).
4. **Tie in movie-night vote** → all tied candidates flagged, no automatic winner. Test in Task 7 (`tally returns all tied leaders`).
5. **Manga/anime with unknown total (null episodes/chapters, ongoing)** → progress shown as "12 / ?", increment never blocked. Test in Task 6 (`nextProgress with null total`).

---

## File Structure

```
src/
  main.tsx                  # providers (QueryClient, Router)
  App.tsx                   # layout + routes
  styles/theme.css          # CSS variables, dark theme, layout
  components/Nav.tsx        # sidebar / bottom tabs
  components/MediaCard.tsx  # poster card
  components/KeyMissing.tsx # "Ajoute ta clé" / "Clé invalide" notice
  lib/http.ts               # HttpFetch type, default = plugin-http fetch, ApiKeyError, getJson()
  lib/settings.ts           # Settings load/save (plugin-store)
  lib/db.ts                 # Database.load singleton
  media/types.ts            # MediaItem, MediaDetails, Provider, MediaKind, Source
  media/tmdb.ts             # TMDB adapter
  media/anilist.ts          # AniList adapter
  media/rawg.ts             # RAWG adapter
  media/search.ts           # searchAll()
  watchlist/progress.ts     # pure progress/status logic
  watchlist/repo.ts         # SQLite CRUD
  nights/vote.ts            # tally()
  nights/ics.ts             # toIcs()
  nights/repo.ts            # SQLite CRUD
  nights/reminders.ts       # checkReminders()
  football/footballData.ts  # football-data.org adapter
  football/repo.ts          # followed teams
  pages/{Home,Search,Title,Watchlist,Nights,NightDetail,Football,Settings}Page.tsx
  test/setup.ts
src-tauri/src/lib.rs        # plugins + SQL migrations
src-tauri/capabilities/default.json
```

---

### Task 1: Foundations — dependencies, plugins, shell, navigation

**Files:**
- Modify: `package.json`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src-tauri/tauri.conf.json`, `README.md`
- Create: `src/styles/theme.css`, `src/components/Nav.tsx`, `src/pages/*Page.tsx` (placeholders), `src/test/setup.ts`
- Delete: `src/App.css`, `src/assets/react.svg`, `public/vite.svg`
- Test: `src/components/Nav.test.tsx`

**Interfaces:**
- Produces: routes `/`, `/search`, `/title/:source/:kind/:id`, `/watchlist`, `/nights`, `/nights/:id`, `/football`, `/settings`; `navItems: {to: string; label: string; icon: string}[]` exported from `Nav.tsx`.

- [ ] **Step 1:** `git init` and first commit of the generated template (so later diffs are reviewable).
- [ ] **Step 2:** Add deps: `pnpm add react-router @tanstack/react-query @tauri-apps/plugin-http @tauri-apps/plugin-sql @tauri-apps/plugin-store @tauri-apps/plugin-notification @tauri-apps/plugin-dialog @tauri-apps/plugin-fs` and `pnpm add -D vitest jsdom @testing-library/react @testing-library/jest-dom`. Add `"test": "vitest run"` script; Vitest config in `vite.config.ts` (`environment: 'jsdom'`, `setupFiles: 'src/test/setup.ts'`).
- [ ] **Step 3:** Rust: add `tauri-plugin-http`, `tauri-plugin-sql` (feature `sqlite`), `tauri-plugin-store`, `tauri-plugin-notification`, `tauri-plugin-dialog`, `tauri-plugin-fs` and register them in `lib.rs` (remove `greet`). Capabilities: their `:default` permissions plus `http:default` with allow-list `https://api.themoviedb.org/*`, `https://image.tmdb.org/*`, `https://graphql.anilist.co/*`, `https://api.rawg.io/*`, `https://api.football-data.org/*`; `sql:default` + `sql:allow-execute`; `fs:allow-write-text-file` for `$DOWNLOAD/*` and `$DOCUMENT/*`. Window: title "Movyx", 1200×800, minWidth 360.
- [ ] **Step 4: Write failing test** `Nav.test.tsx` → `renders the six sections`: render `<Nav/>` in a `MemoryRouter`, expect links with names `Accueil`, `Recherche`, `Watchlist`, `Soirées`, `Foot`, `Réglages`.
- [ ] **Step 5:** Run `pnpm test` → FAIL (Nav not found).
- [ ] **Step 6:** Implement `Nav`, `App` routes with placeholder pages, `main.tsx` providers (QueryClient with `retry: 1`, `staleTime: 5 min`), `theme.css` per Global Constraints.
- [ ] **Step 7:** `pnpm test` → PASS; `pnpm build` → no TS error; `cd src-tauri && cargo check` → OK.
- [ ] **Step 8:** Commit `feat: app shell, navigation and plugins`.

### Task 2: HTTP helper and settings

**Files:** Create `src/lib/http.ts`, `src/lib/settings.ts`, `src/pages/SettingsPage.tsx`, `src/components/KeyMissing.tsx`. Test: `src/lib/http.test.ts`, `src/lib/settings.test.ts`.

**Interfaces:**
- Produces:
  - `type HttpFetch = (url: string, init?: RequestInit) => Promise<Response>`; `defaultFetch: HttpFetch` (plugin-http `fetch`).
  - `class ApiKeyError extends Error { source: Source }`; `class ApiError extends Error { status: number }`.
  - `getJson<T>(url: string, opts: { source: Source; fetch?: HttpFetch; init?: RequestInit }): Promise<T>` — 401/403 → `ApiKeyError`; other non-2xx → `ApiError`; timeout 15 s → `ApiError(status 0)`.
  - `interface Settings { tmdbKey: string; rawgKey: string; footballKey: string; region: string }`; `loadSettings(): Promise<Settings>` (defaults `''` and `'FR'`); `saveSettings(s: Settings): Promise<void>`; hook `useSettings(): { settings: Settings | undefined; save: (s: Settings) => Promise<void> }`.
  - `<KeyMissing source={Source} invalid?: boolean />`.

- [ ] **Step 1: Failing tests:** `getJson throws ApiKeyError on 401`, `throws ApiError on 500 with status`, `returns parsed body on 200` (fake `HttpFetch`); `loadSettings returns defaults when store empty` (mock `@tauri-apps/plugin-store` with `vi.mock`, in-memory map).
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3:** Implement. Store file `settings.json`. Settings page: three password-type inputs with "Afficher" toggle, region select (FR, BE, CH, CA), "Enregistrer", links to each provider's key page, TMDB attribution line.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat: settings and http helper`.

### Task 3: Media model and TMDB adapter

**Files:** Create `src/media/types.ts`, `src/media/tmdb.ts`, `src/media/__fixtures__/tmdb-*.json`. Test: `src/media/tmdb.test.ts`.

**Interfaces:**
- Produces (`types.ts`):
  - `type Source = 'tmdb' | 'anilist' | 'rawg' | 'football'`; `type MediaKind = 'movie' | 'tv' | 'anime' | 'manga' | 'game'`.
  - `interface MediaItem { source: Source; kind: MediaKind; id: string; title: string; year?: number; poster?: string; overview?: string }`.
  - `interface Provider { name: string; logo?: string; type: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' }`.
  - `interface MediaDetails extends MediaItem { genres: string[]; trailerUrl?: string; providers: Provider[]; providersLink?: string; externalLinks: {label: string; url: string}[]; totalUnits?: number | null /* episodes, chapters */ }`.
- Produces (`tmdb.ts`): `searchTmdb(q: string, key: string, f?: HttpFetch): Promise<MediaItem[]>` (`/3/search/multi`, `language=fr-FR`, drop `person`); `trendingTmdb(key, f?)` (`/3/trending/all/week`); `upcomingTmdb(key, region, f?)` (`/3/movie/upcoming`); `detailsTmdb(kind: 'movie'|'tv', id: string, key: string, region: string, f?): Promise<MediaDetails>` (`append_to_response=videos,watch/providers`). Poster URL `https://image.tmdb.org/t/p/w342{path}`. Trailer = first YouTube video of type `Trailer` (prefer `fr`), URL `https://www.youtube.com/watch?v={key}`. `totalUnits` = `number_of_episodes` for tv. Key is sent as `api_key` query param.

- [ ] **Step 1: Failing tests** with fixtures: `searchTmdb maps movie and tv, drops person`; `detailsTmdb picks FR providers with types` (flatrate + rent from fixture); `providers empty when FR missing`; `trailer prefers fr YouTube Trailer`; `throws ApiKeyError on 401`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: TMDB adapter`.

### Task 4: AniList and RAWG adapters, unified search

**Files:** Create `src/media/anilist.ts`, `src/media/rawg.ts`, `src/media/search.ts`, fixtures. Test: `anilist.test.ts`, `rawg.test.ts`, `search.test.ts`.

**Interfaces:**
- Consumes: Task 2 `getJson`, `HttpFetch`; Task 3 types.
- Produces:
  - `searchAnilist(q, f?): Promise<MediaItem[]>` (GraphQL `Page(perPage:20){ media(search:$q){ id type title{romaji english} coverImage{large} startDate{year} description } }`, `type ANIME`→`anime`, `MANGA`→`manga`, title = english ?? romaji, description HTML stripped); `trendingAnilist(f?)`; `detailsAnilist(id, f?): Promise<MediaDetails>` (`externalLinks{site url type}` → `providers` with type `flatrate` for `type: STREAMING`, `trailer{site id}`, `episodes`/`chapters` → `totalUnits`, null allowed).
  - `searchRawg(q, key, f?)` (`/api/games?search=`), `detailsRawg(id, key, f?)` (stores → `providers` type `buy`, `website` → externalLinks).
  - `interface SourceResult { source: Source; items: MediaItem[]; error?: 'missing-key' | 'invalid-key' | 'network' }`; `searchAll(q: string, s: Settings, f?): Promise<SourceResult[]>` — runs sources with `Promise.allSettled`; source without key → `missing-key` without calling it.

- [ ] **Step 1: Failing tests:** `anilist maps anime and manga and strips html`; `anilist details keeps null chapters`; `rawg maps game year from released`; `searchAll marks missing-key without calling fetch`; `one failing source does not hide others` (TMDB fetch rejects → its result has `error:'network'`, AniList items still present).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: anilist, rawg and unified search`.

### Task 5: Search page and title page

**Files:** Create `src/components/MediaCard.tsx`, `src/pages/SearchPage.tsx`, `src/pages/TitlePage.tsx`. Test: `src/pages/SearchPage.test.tsx`.

**Interfaces:**
- Consumes: `searchAll`, `detailsTmdb`, `detailsAnilist`, `detailsRawg`, `useSettings`, `KeyMissing`.
- Produces: `<MediaCard item={MediaItem} />` linking to `/title/{source}/{kind}/{id}`; `useAddToWatchlist` hook slot is filled in Task 6 (TitlePage renders the button from Task 6).

- [ ] **Step 1: Failing tests:** `SearchPage shows results grouped by kind` (filters chips Tout / Films / Séries / Animes / Mangas / Jeux); `SearchPage shows key message` for `invalid-key`; `shows Réessayer on network error`. Mock `searchAll`.
- [ ] **Step 2–4:** FAIL → implement (input debounced 400 ms, query ≥ 2 chars, query in URL `?q=`) → PASS.
- [ ] **Step 5:** TitlePage: poster, title, year, genres, synopsis, trailer button (opens via plugin-opener `openUrl`), "Où regarder" grouped by type (Abonnement / Gratuit / Location / Achat) with logos, link to `providersLink`, empty-state text from Review Focus 3, TMDB attribution. Manual check in `pnpm tauri dev`: search "Dune", open the film, see providers.
- [ ] **Step 6:** Commit `feat: search and title pages`.

### Task 6: Database and watchlist

**Files:** Modify `src-tauri/src/lib.rs` (migrations). Create `src/lib/db.ts`, `src/watchlist/progress.ts`, `src/watchlist/repo.ts`, `src/pages/WatchlistPage.tsx`, `src/components/WatchlistButton.tsx`; modify `TitlePage.tsx`. Test: `src/watchlist/progress.test.ts`.

**Interfaces:**
- Produces:
  - Migration v1 (Rust `Migration`, db `sqlite:movyx.db`) creating all tables of the spec's "Stockage local SQLite" section, primary key of `watchlist` = `(source, kind, id)`, `movie_nights.id` INTEGER AUTOINCREMENT, `followed_teams.team_id` INTEGER PK, foreign keys `ON DELETE CASCADE` for night tables.
  - `getDb(): Promise<Database>`.
  - `type WatchStatus = 'todo' | 'watching' | 'done'`; `interface WatchEntry extends MediaItem { status: WatchStatus; rating: number | null; progress: number; total: number | null; addedAt: string; updatedAt: string }`.
  - `nextProgress(e: Pick<WatchEntry,'progress'|'total'|'status'>, delta: 1 | -1): {progress: number; status: WatchStatus}` — never below 0, capped at total when total known, reaching total → `done`, going from 0 to 1 → `watching`.
  - `formatProgress(progress, total): string` → `"12 / ?"` when total null.
  - repo: `listWatchlist(status?: WatchStatus)`, `getEntry(source, kind, id)`, `upsertEntry(e)`, `setStatus(key, status)`, `setRating(key, rating: 1..10 | null)`, `setProgress(key, progress)`, `removeEntry(key)` where `key = {source, kind, id}`.

- [ ] **Step 1: Failing tests:** `nextProgress increments and switches to watching`; `nextProgress reaching total marks done`; `nextProgress never below zero`; `nextProgress with null total` (progress 12 → 13, status stays `watching`); `formatProgress unknown total`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Watchlist page: tabs À voir / En cours / Vu, filter by kind, cards with progress +/- (only tv/anime/manga), rating, delete. TitlePage: `WatchlistButton` (add / change status). Manual check: add a series, increment progress, restart the app, data still there.
- [ ] **Step 6:** Commit `feat: local watchlist`.

### Task 7: Movie nights — votes and ICS export

**Files:** Create `src/nights/vote.ts`, `src/nights/ics.ts`, `src/nights/repo.ts`, `src/pages/NightsPage.tsx`, `src/pages/NightDetailPage.tsx`. Test: `vote.test.ts`, `ics.test.ts`.

**Interfaces:**
- Produces:
  - `interface Night { id: number; title: string; startsAt: string /* ISO */; notes: string; chosenItem: string | null }`; `interface Candidate { ref: string /* `${source}:${kind}:${id}` */; title: string; poster?: string }`; `interface Vote { guest: string; ref: string }`.
  - `tally(candidates: Candidate[], votes: Vote[]): { ref: string; count: number; leader: boolean }[]` — sorted desc, every candidate with the max count (> 0) has `leader: true`; one vote per guest (last one wins).
  - `toIcs(n: Night, candidates: Candidate[], durationMinutes = 180): string` — RFC 5545, CRLF line endings, `UID:movyx-night-{id}@movyx`, `DTSTART`/`DTEND` in UTC `YYYYMMDDTHHMMSSZ`, `SUMMARY:{title}`, `DESCRIPTION` lists candidates (escaped `,;\n`), `BEGIN:VALARM` 1 h before.
  - repo: `listNights()`, `getNight(id)`, `createNight({title, startsAt, notes})`, `updateNight`, `deleteNight`, `addGuest/removeGuest(nightId, name)`, `addCandidate/removeCandidate(nightId, MediaItem)`, `castVote(nightId, guest, ref)`, `chooseItem(nightId, ref)`.

- [ ] **Step 1: Failing tests:** `tally counts one vote per guest`; `tally returns all tied leaders`; `tally no leader when no votes`; `toIcs uses CRLF and UTC dates`; `toIcs escapes commas and semicolons`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Pages: list (à venir / passées), create form, detail with guests, candidates (picker from watchlist "À voir" + search), vote grid (guest × candidate, organiser enters votes), "Choisir ce film", "Exporter vers l'agenda" (dialog `save` → `fs.writeTextFile` `.ics`). Manual check: export opens in a calendar app.
- [ ] **Step 6:** Commit `feat: movie nights`.

### Task 8: Reminders

**Files:** Create `src/nights/reminders.ts`; modify `App.tsx`. Test: `reminders.test.ts`.

**Interfaces:**
- Consumes: `listNights()`.
- Produces: `dueReminders(nights: Night[], now: Date, notified: Set<number>): Night[]` — nights starting within the next 60 min and not yet notified; `startReminderLoop(): () => void` — requests notification permission once, checks every 60 s and on start, sends `"Soirée ciné : {title} à {HH:mm}"`, stores notified ids in the store key `notifiedNights`.

- [ ] **Step 1: Failing tests:** `dueReminders returns night in 30 min`; `ignores night already notified`; `ignores past night`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: movie night reminders`.

### Task 9: Football

**Files:** Create `src/football/footballData.ts`, `src/football/repo.ts`, `src/pages/FootballPage.tsx`, fixtures. Test: `footballData.test.ts`.

**Interfaces:**
- Produces:
  - `interface Team { id: number; name: string; crest?: string }`; `interface Match { id: number; utcDate: string; competition: string; home: Team; away: Team; status: 'SCHEDULED' | 'TIMED' | 'IN_PLAY' | 'PAUSED' | 'FINISHED' | string; score: { home: number | null; away: number | null } }`.
  - `COMPETITIONS = ['FL1','PL','PD','SA','BL1','CL']`; `listTeams(code, key, f?)` (`/v4/competitions/{code}/teams`), `teamMatches(teamId, key, f?)` (`/v4/teams/{id}/matches?dateFrom=-14d&dateTo=+30d`); header `X-Auth-Token`.
  - repo: `listFollowed()`, `follow(team)`, `unfollow(id)`.

- [ ] **Step 1: Failing tests:** `teamMatches maps scores and null for scheduled`; `sends X-Auth-Token header`; `429 becomes ApiError with status 429`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Page: followed teams; "Suivre une équipe" (competition then team); per team: next matches (date, opponent) and last results. Footer note: "Diffusion : consulte le diffuseur officiel" (no stream links). 429 → "Limite gratuite atteinte, réessaie dans une minute".
- [ ] **Step 6:** Commit `feat: football follow-up`.

### Task 10: Home dashboard

**Files:** Modify `src/pages/HomePage.tsx`. Test: `HomePage.test.tsx`.

**Interfaces:** Consumes `trendingTmdb`, `upcomingTmdb`, `trendingAnilist`, `listNights`, `listFollowed` + `teamMatches`, `listWatchlist('watching')`.

- [ ] **Step 1: Failing test:** `HomePage renders sections independently` — with TMDB key missing, "Tendances films & séries" shows `KeyMissing` while "Animes du moment" and "Prochaine soirée" render.
- [ ] **Step 2–4:** FAIL → implement sections: Prochaine soirée, En cours (watchlist), Tendances films & séries, Sorties de la semaine, Animes du moment, Prochains matchs → PASS.
- [ ] **Step 5:** Commit `feat: home dashboard`.

### Task 11: Packaging — desktop and Android

**Files:** `src-tauri/tauri.conf.json`, `src-tauri/icons/*`, `src-tauri/gen/android/*` (generated), `README.md`.

- [ ] **Step 1:** Icon: generate from a 1024×1024 PNG with `pnpm tauri icon <file>`.
- [ ] **Step 2:** `pnpm tauri build` on Linux → `.deb` and AppImage produced in `src-tauri/target/release/bundle/`. Launch the AppImage, run the smoke path: settings → search → add to watchlist → create night.
- [ ] **Step 3:** Android: check `ANDROID_HOME`, `NDK_HOME`, JDK 17; `rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android i686-linux-android`; `pnpm tauri android init`; add `INTERNET` and `POST_NOTIFICATIONS` permissions if missing; `pnpm tauri android build --apk` → APK produced. Install on device/emulator, same smoke path, check bottom tab bar layout.
- [ ] **Step 4:** Windows: document in README the build on Windows (`pnpm tauri build` → `.msi`/`.exe`) or via GitHub Actions `tauri-action` (cross-build from Linux is not supported for MSI).
- [ ] **Step 5:** README: purpose, sources and how to get each free key, build commands per platform, legal note (guide only).
- [ ] **Step 6:** Commit `chore: packaging for desktop and android`.
