import type { HistoryEntry, EpisodeKey } from "./repo";

/** Past this share of the video only the credits are left. */
const FINISHED_AT = 0.92;
/** Opened by mistake, or just to try a player: not worth a line in the history. */
export const MIN_WATCHED = 15;

export const isFinished = (position: number, duration: number, ended = false) => ended || (duration > 0 && position / duration >= FINISHED_AT);

export interface ResumePoint {
  episode: EpisodeKey | null;
  /** Seconds; 0 for an episode not started yet. */
  position: number;
}

/** Where to go on from: the same video when unfinished, else the next episode; null when there is nothing left. */
export function resumePoint(e: HistoryEntry): ResumePoint | null {
  if (!e.finished) return { episode: e.episode, position: e.position };
  return e.next ? { episode: e.next, position: 0 } : null;
}

/** The latest entry of each title still having something to watch (entries: most recent first). */
export function toResume(entries: HistoryEntry[]): HistoryEntry[] {
  const latest = new Map<string, HistoryEntry>();
  for (const e of entries) {
    const key = `${e.source}:${e.kind}:${e.id}`;
    if (!latest.has(key)) latest.set(key, e);
  }
  return [...latest.values()].filter((e) => resumePoint(e) !== null);
}

/** Address that starts playing where the person left off. */
export function resumePath(e: HistoryEntry, point: ResumePoint | null = resumePoint(e)): string {
  const base = `/title/${e.source}/${e.kind}/${encodeURIComponent(e.id)}`;
  if (!point) return base;
  return `${base}?play=1${point.episode ? `&s=${point.episode.season}&e=${point.episode.episode}` : ""}`;
}

export const episodeLabel = (k: EpisodeKey | null) => (k ? `S${k.season} É${k.episode}` : undefined);

/** 3725 → "1:02:05". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
