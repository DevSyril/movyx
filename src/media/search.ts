import { errorKind, type ErrorKind, type HttpFetch } from "../lib/http";
import type { Settings } from "../lib/settings";
import { searchAnilist } from "./anilist";
import { searchRawg } from "./rawg";
import { searchTmdb } from "./tmdb";
import type { MediaItem, MediaKind, Source } from "./types";
import { getPluginsForKind } from "../plugins/registry";

export type SourceErrorKind = "missing-key" | ErrorKind;

export interface SourceResult {
  source: Source;
  items: MediaItem[];
  error?: SourceErrorKind;
}

type Searcher = { source: Source; key?: string; run: () => Promise<MediaItem[]> };

async function runPluginSearch(
  plugin: { id: Source; name: string; search: (q: string, opts: { kind?: MediaKind }) => Promise<MediaItem[]> },
  q: string,
): Promise<SourceResult> {
  try {
    return { source: plugin.id, items: await plugin.search(q, {}) };
  } catch (e) {
    return { source: plugin.id, items: [], error: errorKind(e) };
  }
}

export async function searchAll(q: string, s: Settings, f?: HttpFetch): Promise<SourceResult[]> {
  const searchers: Searcher[] = [
    { source: "tmdb", key: s.tmdbKey, run: () => searchTmdb(q, s.tmdbKey, f) },
    { source: "anilist", run: () => searchAnilist(q, f) },
    { source: "rawg", key: s.rawgKey, run: () => searchRawg(q, s.rawgKey, f) },
  ];

  const officialResults = await Promise.all(
    searchers.map(async ({ source, key, run }): Promise<SourceResult> => {
      if (key !== undefined && !key) return { source, items: [], error: "missing-key" };
      try {
        return { source, items: await run() };
      } catch (e) {
        return { source, items: [], error: errorKind(e) };
      }
    }),
  );

  const kinds: MediaKind[] = ['movie', 'tv', 'anime', 'manga', 'game'];
  const pluginSearches: Promise<SourceResult>[] = [];

  for (const kind of kinds) {
    const plugins = getPluginsForKind(kind);
    for (const plugin of plugins) {
      pluginSearches.push(
        runPluginSearch({ id: plugin.id as Source, name: plugin.name, search: plugin.search }, q),
      );
    }
  }

  const pluginResults = await Promise.all(pluginSearches);

  return [...officialResults, ...pluginResults];
}
