import { getDb } from "../lib/db";
import type { MediaItem } from "../media/types";
import type { Candidate, Night, Vote } from "./types";

interface NightRow { id: number; title: string; starts_at: string; notes: string; chosen_item: string | null }

const fromRow = (r: NightRow): Night => ({ id: r.id, title: r.title, startsAt: r.starts_at, notes: r.notes, chosenItem: r.chosen_item });

export const refOf = (i: Pick<MediaItem, "source" | "kind" | "id">) => `${i.source}:${i.kind}:${i.id}`;

export async function listNights(): Promise<Night[]> {
  const db = await getDb();
  return (await db.select<NightRow[]>("SELECT * FROM movie_nights ORDER BY starts_at ASC")).map(fromRow);
}

/** A night with what the overview shows: head counts and the film picked, if any. */
export interface NightSummary extends Night {
  guests: number;
  candidates: number;
  chosenTitle: string | null;
  chosenPoster: string | null;
}

export async function listNightSummaries(): Promise<NightSummary[]> {
  const db = await getDb();
  const rows = await db.select<(NightRow & { guests: number; candidates: number; chosen_title: string | null; chosen_poster: string | null })[]>(
    `SELECT n.*,
       (SELECT COUNT(*) FROM night_guests g WHERE g.night_id = n.id) AS guests,
       (SELECT COUNT(*) FROM night_candidates c WHERE c.night_id = n.id) AS candidates,
       pick.title AS chosen_title, pick.poster AS chosen_poster
     FROM movie_nights n
     LEFT JOIN night_candidates pick ON pick.night_id = n.id AND pick.ref = n.chosen_item
     ORDER BY n.starts_at ASC`,
  );
  return rows.map((r) => ({
    ...fromRow(r),
    guests: Number(r.guests),
    candidates: Number(r.candidates),
    chosenTitle: r.chosen_title,
    chosenPoster: r.chosen_poster,
  }));
}

export async function getNight(id: number): Promise<Night | null> {
  const db = await getDb();
  const rows = await db.select<NightRow[]>("SELECT * FROM movie_nights WHERE id = $1", [id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function createNight(n: { title: string; startsAt: string; notes: string }): Promise<number> {
  const db = await getDb();
  const r = await db.execute("INSERT INTO movie_nights (title, starts_at, notes) VALUES ($1, $2, $3)", [n.title, n.startsAt, n.notes]);
  return Number(r.lastInsertId);
}

export async function updateNight(n: Pick<Night, "id" | "title" | "startsAt" | "notes">): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE movie_nights SET title = $1, starts_at = $2, notes = $3 WHERE id = $4", [n.title, n.startsAt, n.notes, n.id]);
}

export async function deleteNight(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM movie_nights WHERE id = $1", [id]);
}

export async function listGuests(nightId: number): Promise<string[]> {
  const db = await getDb();
  return (await db.select<{ name: string }[]>("SELECT name FROM night_guests WHERE night_id = $1 ORDER BY name", [nightId])).map((r) => r.name);
}

export async function addGuest(nightId: number, name: string): Promise<void> {
  const db = await getDb();
  await db.execute("INSERT OR IGNORE INTO night_guests (night_id, name) VALUES ($1, $2)", [nightId, name]);
}

export async function removeGuest(nightId: number, name: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM night_guests WHERE night_id = $1 AND name = $2", [nightId, name]);
  await db.execute("DELETE FROM night_votes WHERE night_id = $1 AND guest_name = $2", [nightId, name]);
}

export async function listCandidates(nightId: number): Promise<Candidate[]> {
  const db = await getDb();
  const rows = await db.select<{ ref: string; title: string; poster: string | null }[]>(
    "SELECT ref, title, poster FROM night_candidates WHERE night_id = $1 ORDER BY rowid",
    [nightId],
  );
  return rows.map((r) => ({ ref: r.ref, title: r.title, poster: r.poster ?? undefined }));
}

export async function addCandidate(nightId: number, item: MediaItem): Promise<void> {
  const db = await getDb();
  await db.execute("INSERT OR IGNORE INTO night_candidates (night_id, ref, title, poster) VALUES ($1, $2, $3, $4)", [
    nightId,
    refOf(item),
    item.title,
    item.poster ?? null,
  ]);
}

export async function removeCandidate(nightId: number, ref: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM night_candidates WHERE night_id = $1 AND ref = $2", [nightId, ref]);
  await db.execute("DELETE FROM night_votes WHERE night_id = $1 AND candidate_ref = $2", [nightId, ref]);
  await db.execute("UPDATE movie_nights SET chosen_item = NULL WHERE id = $1 AND chosen_item = $2", [nightId, ref]);
}

export async function listVotes(nightId: number): Promise<Vote[]> {
  const db = await getDb();
  const rows = await db.select<{ guest_name: string; candidate_ref: string }[]>(
    "SELECT guest_name, candidate_ref FROM night_votes WHERE night_id = $1",
    [nightId],
  );
  return rows.map((r) => ({ guest: r.guest_name, ref: r.candidate_ref }));
}

export async function castVote(nightId: number, guest: string, ref: string | null): Promise<void> {
  const db = await getDb();
  if (ref === null) {
    await db.execute("DELETE FROM night_votes WHERE night_id = $1 AND guest_name = $2", [nightId, guest]);
    return;
  }
  await db.execute(
    "INSERT INTO night_votes (night_id, guest_name, candidate_ref) VALUES ($1, $2, $3) ON CONFLICT(night_id, guest_name) DO UPDATE SET candidate_ref = excluded.candidate_ref",
    [nightId, guest, ref],
  );
}

export async function chooseItem(nightId: number, ref: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE movie_nights SET chosen_item = $1 WHERE id = $2", [ref, nightId]);
}
