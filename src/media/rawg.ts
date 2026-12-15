import { getJson, type HttpFetch } from "../lib/http";
import type { MediaDetails, MediaItem } from "./types";

const API = "https://api.rawg.io/api";

interface RawgGame {
  id: number;
  name: string;
  released?: string | null;
  background_image?: string | null;
  description_raw?: string;
  genres?: { name: string }[];
  website?: string;
  stores?: { store: { name: string; domain?: string } }[];
}

function toItem(g: RawgGame): MediaItem {
  return {
    source: "rawg",
    kind: "game",
    id: String(g.id),
    title: g.name,
    year: g.released ? Number(g.released.slice(0, 4)) || undefined : undefined,
    poster: g.background_image ?? undefined,
  };
}

export async function searchRawg(q: string, key: string, f?: HttpFetch): Promise<MediaItem[]> {
  const u = new URL(`${API}/games`);
  u.searchParams.set("key", key);
  u.searchParams.set("search", q);
  u.searchParams.set("page_size", "20");
  const data = await getJson<{ results: RawgGame[] }>(u.toString(), { source: "rawg", fetch: f });
  return data.results.map(toItem);
}

export async function detailsRawg(id: string, key: string, f?: HttpFetch): Promise<MediaDetails> {
  const g = await getJson<RawgGame>(`${API}/games/${encodeURIComponent(id)}?key=${encodeURIComponent(key)}`, { source: "rawg", fetch: f });
  return {
    ...toItem(g),
    overview: g.description_raw || undefined,
    genres: (g.genres ?? []).map((x) => x.name),
    providers: (g.stores ?? []).map((s) => ({
      name: s.store.name,
      type: "buy" as const,
      url: s.store.domain ? `https://${s.store.domain}` : undefined,
    })),
    externalLinks: [
      ...(g.website ? [{ label: "Site officiel", url: g.website }] : []),
      { label: "Fiche RAWG", url: `https://rawg.io/games/${g.id}` },
    ],
  };
}
