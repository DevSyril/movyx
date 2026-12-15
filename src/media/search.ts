import { errorKind, type HttpFetch } from "../lib/http";
import type { Settings } from "../lib/settings";
import { searchAnilist } from "./anilist";
import { searchRawg } from "./rawg";
import { searchTmdb } from "./tmdb";
import type { MediaItem, Source } from "./types";

export type SourceErrorKind = "missing-key" | "invalid-key" | "network" | "rate-limit";

export interface SourceResult {
  source: Source;
  items: MediaItem[];
  error?: SourceErrorKind;
}

type Searcher = { source: Source; key?: string; run: () => Promise<MediaItem[]> };

export async function searchAll(q: string, s: Settings, f?: HttpFetch): Promise<SourceResult[]> {
  const searchers: Searcher[] = [
    { source: "tmdb", key: s.tmdbKey, run: () => searchTmdb(q, s.tmdbKey, f) },
    { source: "anilist", run: () => searchAnilist(q, f) },
    { source: "rawg", key: s.rawgKey, run: () => searchRawg(q, s.rawgKey, f) },
  ];
  return Promise.all(
    searchers.map(async ({ source, key, run }): Promise<SourceResult> => {
      if (key !== undefined && !key) return { source, items: [], error: "missing-key" };
      try {
        return { source, items: await run() };
      } catch (e) {
        return { source, items: [], error: errorKind(e) };
      }
    }),
  );
}
