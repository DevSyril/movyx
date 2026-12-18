import { getDb } from "../lib/db";
import { getDefaultFetch } from "../lib/http";
import type { MediaDetails, MediaKind, Source } from "../media/types";

/** Title sheets of downloaded media, so their page opens without network. */

export interface OfflineRef {
  source: Source;
  kind: MediaKind;
  id: string;
}

interface Row {
  source: Source;
  kind: MediaKind;
  id: string;
  data: string;
}

/** Remote image → data: URL, so it shows offline. Keeps the URL if it cannot be fetched. */
async function inlineImage(url: string | undefined): Promise<string | undefined> {
  if (!url || url.startsWith("data:")) return url;
  try {
    const fetch = await getDefaultFetch();
    const res = await fetch(url);
    if (!res.ok) return url;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return url;
  }
}

/** Stores (or refreshes) the sheet with its poster and backdrop inlined. */
export async function saveOfflineDetails(details: MediaDetails): Promise<void> {
  const { offline: _served, ...d } = details; // a copy served offline is stored as a plain sheet
  const [poster, backdrop] = await Promise.all([inlineImage(d.poster), inlineImage(d.backdrop)]);
  const db = await getDb();
  await db.execute(
    `INSERT INTO offline_details (source, kind, id, data, saved_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT(source, kind, id) DO UPDATE SET data = excluded.data, saved_at = excluded.saved_at`,
    [d.source, d.kind, d.id, JSON.stringify({ ...d, poster, backdrop }), new Date().toISOString()],
  );
}

export async function loadOfflineDetails(ref: OfflineRef): Promise<MediaDetails | null> {
  const db = await getDb();
  const rows = await db.select<Row[]>("SELECT * FROM offline_details WHERE source = $1 AND kind = $2 AND id = $3", [
    ref.source,
    ref.kind,
    ref.id,
  ]);
  return rows[0] ? (JSON.parse(rows[0].data) as MediaDetails) : null;
}

/** Forgets the sheet(s) of a media, once none of its downloads is left. */
export async function deleteOfflineDetails(kind: string, id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM offline_details WHERE kind = $1 AND id = $2", [kind, id]);
}

/** Every stored sheet, keyed `kind:id` (how downloads refer to their media). */
export async function listOfflineDetails(): Promise<Map<string, MediaDetails>> {
  const db = await getDb();
  const rows = await db.select<Row[]>("SELECT * FROM offline_details");
  return new Map(rows.map((r) => [`${r.kind}:${r.id}`, JSON.parse(r.data) as MediaDetails]));
}

/**
 * Online first; on failure, the stored sheet if there is one, else the
 * original error (an invalid key must still say so).
 */
export async function withOfflineFallback(ref: OfflineRef, online: () => Promise<MediaDetails>): Promise<MediaDetails> {
  try {
    return await online();
  } catch (error) {
    const stored = await loadOfflineDetails(ref).catch(() => null);
    if (stored) return { ...stored, offline: true };
    throw error;
  }
}
