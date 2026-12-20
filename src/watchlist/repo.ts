import { getDb } from "../lib/db";
import { KIND_LABEL, type MediaItem, type MediaKind, type Source } from "../media/types";
import type { WatchStatus } from "./progress";

export interface WatchEntry extends MediaItem {
  status: WatchStatus;
  rating: number | null;
  progress: number;
  total: number | null;
  addedAt: string;
  updatedAt: string;
}

export type EntryKey = { source: Source; kind: MediaKind; id: string };

interface Row {
  source: Source;
  kind: MediaKind;
  id: string;
  title: string;
  poster: string | null;
  year: number | null;
  status: WatchStatus;
  rating: number | null;
  progress: number;
  total: number | null;
  added_at: string;
  updated_at: string;
}

const fromRow = (r: Row): WatchEntry => ({
  source: r.source,
  kind: r.kind,
  id: r.id,
  title: r.title,
  poster: r.poster ?? undefined,
  year: r.year ?? undefined,
  status: r.status,
  rating: r.rating,
  progress: r.progress,
  total: r.total,
  addedAt: r.added_at,
  updatedAt: r.updated_at,
});

const now = () => new Date().toISOString();
const WHERE_KEY = "source = $1 AND kind = $2 AND id = $3";
const keyParams = (k: EntryKey) => [k.source, k.kind, k.id];

export async function listWatchlist(status?: WatchStatus): Promise<WatchEntry[]> {
  const db = await getDb();
  const rows = status
    ? await db.select<Row[]>("SELECT * FROM watchlist WHERE status = $1 ORDER BY updated_at DESC", [status])
    : await db.select<Row[]>("SELECT * FROM watchlist ORDER BY updated_at DESC");
  // Entries of a kind the app no longer handles stay stored, but are not shown.
  return rows.filter((r) => r.kind in KIND_LABEL).map(fromRow);
}

export async function getEntry(k: EntryKey): Promise<WatchEntry | null> {
  const db = await getDb();
  const rows = await db.select<Row[]>(`SELECT * FROM watchlist WHERE ${WHERE_KEY}`, keyParams(k));
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function addEntry(item: MediaItem, total: number | null, status: WatchStatus = "todo"): Promise<void> {
  const db = await getDb();
  const t = now();
  await db.execute(
    `INSERT INTO watchlist (source, kind, id, title, poster, year, status, rating, progress, total, added_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, 0, $8, $9, $10)
     ON CONFLICT(source, kind, id) DO UPDATE SET title = excluded.title, poster = excluded.poster, total = excluded.total, updated_at = excluded.updated_at`,
    [item.source, item.kind, item.id, item.title, item.poster ?? null, item.year ?? null, status, total, t, t],
  );
}

async function update(k: EntryKey, set: string, values: unknown[]): Promise<void> {
  const db = await getDb();
  const n = values.length;
  await db.execute(`UPDATE watchlist SET ${set}, updated_at = $${n + 1} WHERE source = $${n + 2} AND kind = $${n + 3} AND id = $${n + 4}`, [
    ...values,
    now(),
    ...keyParams(k),
  ]);
}

export const setStatus = (k: EntryKey, status: WatchStatus) => update(k, "status = $1", [status]);
export const setTotal = (k: EntryKey, total: number | null) => update(k, "total = $1", [total]);
export const setRating = (k: EntryKey, rating: number | null) => update(k, "rating = $1", [rating]);
export const setProgress = (k: EntryKey, progress: number, status: WatchStatus) =>
  update(k, "progress = $1, status = $2", [progress, status]);

export async function removeEntry(k: EntryKey): Promise<void> {
  const db = await getDb();
  await db.execute(`DELETE FROM watchlist WHERE ${WHERE_KEY}`, keyParams(k));
}
