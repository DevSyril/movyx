import { getDb } from "../lib/db";
import type { MediaItem, MediaKind, Source } from "../media/types";

export interface EpisodeKey {
  season: number;
  episode: number;
}

/** What was watched of a film, or of one episode. */
export interface HistoryEntry {
  source: Source;
  kind: MediaKind;
  id: string;
  title: string;
  poster?: string;
  year?: number;
  /** null for a film. */
  episode: EpisodeKey | null;
  /** Seconds. */
  position: number;
  duration: number;
  finished: boolean;
  /** The episode that follows, when there is one. */
  next: EpisodeKey | null;
  /** Player used (see playerKey), to find it again. */
  player?: string;
  watchedAt: string;
}

export type HistoryRef = Pick<HistoryEntry, "source" | "kind" | "id">;

interface Row {
  source: Source;
  kind: MediaKind;
  id: string;
  season: number;
  episode: number;
  title: string;
  poster: string | null;
  year: number | null;
  position: number;
  duration: number;
  finished: number;
  next_season: number | null;
  next_episode: number | null;
  player: string | null;
  watched_at: string;
}

const fromRow = (r: Row): HistoryEntry => ({
  source: r.source,
  kind: r.kind,
  id: r.id,
  title: r.title,
  poster: r.poster ?? undefined,
  year: r.year ?? undefined,
  episode: r.episode > 0 ? { season: r.season, episode: r.episode } : null,
  position: r.position,
  duration: r.duration,
  finished: !!r.finished,
  next: r.next_season != null && r.next_episode != null ? { season: r.next_season, episode: r.next_episode } : null,
  player: r.player ?? undefined,
  watchedAt: r.watched_at,
});

/** Everything watched, most recent first. */
export async function listHistory(): Promise<HistoryEntry[]> {
  const db = await getDb();
  return (await db.select<Row[]>("SELECT * FROM watch_history ORDER BY watched_at DESC")).map(fromRow);
}

/** What was watched of one title, most recent first. */
export async function listTitleHistory(k: HistoryRef): Promise<HistoryEntry[]> {
  const db = await getDb();
  const rows = await db.select<Row[]>(
    "SELECT * FROM watch_history WHERE source = $1 AND kind = $2 AND id = $3 ORDER BY watched_at DESC",
    [k.source, k.kind, k.id],
  );
  return rows.map(fromRow);
}

export async function saveProgress(
  item: MediaItem,
  p: Pick<HistoryEntry, "episode" | "position" | "duration" | "finished" | "next" | "player">,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO watch_history (source, kind, id, season, episode, title, poster, year, position, duration, finished, next_season, next_episode, player, watched_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT(source, kind, id, season, episode) DO UPDATE SET title = excluded.title, poster = excluded.poster, year = excluded.year,
       position = excluded.position, duration = excluded.duration, finished = excluded.finished,
       next_season = excluded.next_season, next_episode = excluded.next_episode, player = excluded.player, watched_at = excluded.watched_at`,
    [
      item.source, item.kind, item.id, p.episode?.season ?? 0, p.episode?.episode ?? 0,
      // An offline sheet carries its poster inline: too big to copy here.
      item.title, item.poster?.startsWith("data:") ? null : (item.poster ?? null), item.year ?? null,
      p.position, p.duration, p.finished ? 1 : 0, p.next?.season ?? null, p.next?.episode ?? null, p.player ?? null,
      new Date().toISOString(),
    ],
  );
}

export async function removeFromHistory(e: HistoryEntry): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM watch_history WHERE source = $1 AND kind = $2 AND id = $3 AND season = $4 AND episode = $5", [
    e.source, e.kind, e.id, e.episode?.season ?? 0, e.episode?.episode ?? 0,
  ]);
}

export async function clearHistory(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM watch_history");
}
