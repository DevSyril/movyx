import { getJson, type HttpFetch } from "../lib/http";
import type { MediaDetails, MediaItem, Provider, ProviderType, Season } from "./types";

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";

interface TmdbResult {
  media_type?: string;
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
}

interface TmdbProviderEntry {
  provider_name: string;
  logo_path?: string;
}

type TmdbRegionProviders = { link?: string } & Partial<Record<ProviderType, TmdbProviderEntry[]>>;

interface TmdbDetails extends TmdbResult {
  genres?: { name: string }[];
  homepage?: string;
  number_of_episodes?: number;
  seasons?: { season_number: number; name?: string; episode_count?: number }[];
  status?: string;
  videos?: { results: { site: string; type: string; key: string; iso_639_1?: string }[] };
  "watch/providers"?: { results: Record<string, TmdbRegionProviders> };
}

function url(path: string, key: string, params: Record<string, string> = {}): string {
  const u = new URL(API + path);
  u.searchParams.set("api_key", key);
  u.searchParams.set("language", "fr-FR");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

const yearOf = (date?: string) => (date ? Number(date.slice(0, 4)) || undefined : undefined);
const poster = (path?: string | null) => (path ? `${IMG}/w342${path}` : undefined);
const backdrop = (path?: string | null) => (path ? `${IMG}/w1280${path}` : undefined);

function toItem(r: TmdbResult, kind: "movie" | "tv"): MediaItem {
  return {
    source: "tmdb",
    kind,
    id: String(r.id),
    title: r.title ?? r.name ?? "Sans titre",
    year: yearOf(r.release_date ?? r.first_air_date),
    poster: poster(r.poster_path),
    backdrop: backdrop(r.backdrop_path),
    overview: r.overview || undefined,
  };
}

function mapSeasons(raw: NonNullable<TmdbDetails["seasons"]>): Season[] {
  const all = raw
    .filter((s) => (s.episode_count ?? 0) > 0)
    .map((s) => ({ number: s.season_number, name: s.name || `Saison ${s.season_number}`, episodes: s.episode_count! }));
  const regular = all.filter((s) => s.number > 0);
  return regular.length > 0 ? regular : all;
}

function mapResults(results: TmdbResult[], fallbackKind?: "movie" | "tv"): MediaItem[] {
  return results.flatMap((r) => {
    const kind = (r.media_type ?? fallbackKind) as string;
    return kind === "movie" || kind === "tv" ? [toItem(r, kind)] : [];
  });
}

export async function searchTmdb(q: string, key: string, f?: HttpFetch): Promise<MediaItem[]> {
  const data = await getJson<{ results: TmdbResult[] }>(url("/search/multi", key, { query: q, include_adult: "false" }), { source: "tmdb", fetch: f });
  return mapResults(data.results);
}

export async function trendingTmdb(key: string, f?: HttpFetch): Promise<MediaItem[]> {
  const data = await getJson<{ results: TmdbResult[] }>(url("/trending/all/week", key), { source: "tmdb", fetch: f });
  return mapResults(data.results);
}

export async function upcomingTmdb(key: string, region: string, f?: HttpFetch): Promise<MediaItem[]> {
  const data = await getJson<{ results: TmdbResult[] }>(url("/movie/upcoming", key, { region }), { source: "tmdb", fetch: f });
  return mapResults(data.results, "movie");
}

export interface DiscoverParams {
  with_genres?: string;
  year?: string;
  with_origin_country?: string;
  sort_by?: string;
  "vote_average.gte"?: string;
  page?: string;
}

export async function discoverTmdb(
  kind: "movie" | "tv",
  key: string,
  region: string,
  params: DiscoverParams = {},
  f?: HttpFetch,
): Promise<{ results: MediaItem[]; total_pages: number; total_results: number }> {
  const endpoint = kind === "movie" ? "/discover/movie" : "/discover/tv";
  const data = await getJson<{ results: TmdbResult[]; total_pages: number; total_results: number }>(
    url(endpoint, key, { region, ...params }),
    { source: "tmdb", fetch: f },
  );
  return {
    results: mapResults(data.results, kind),
    total_pages: data.total_pages,
    total_results: data.total_results,
  };
}

const PROVIDER_ORDER: ProviderType[] = ["flatrate", "free", "ads", "rent", "buy"];

function pickTrailer(videos: NonNullable<TmdbDetails["videos"]>["results"]): string | undefined {
  const yt = videos.filter((v) => v.site === "YouTube");
  const best =
    yt.find((v) => v.type === "Trailer" && v.iso_639_1 === "fr") ??
    yt.find((v) => v.type === "Trailer") ??
    yt.find((v) => v.type === "Teaser");
  return best ? `https://www.youtube.com/watch?v=${best.key}` : undefined;
}

export async function detailsTmdb(
  kind: "movie" | "tv",
  id: string,
  key: string,
  region: string,
  f?: HttpFetch,
): Promise<MediaDetails> {
  const d = await getJson<TmdbDetails>(
    url(`/${kind}/${id}`, key, { append_to_response: "videos,watch/providers", include_video_language: "fr,en,null" }),
    { source: "tmdb", fetch: f },
  );
  const regional = d["watch/providers"]?.results?.[region];
  const providers: Provider[] = regional
    ? PROVIDER_ORDER.flatMap((type) =>
        (regional[type] ?? []).map((p) => ({
          name: p.provider_name,
          logo: p.logo_path ? `${IMG}/w92${p.logo_path}` : undefined,
          type,
        })),
      )
    : [];
  return {
    ...toItem(d, kind),
    genres: (d.genres ?? []).map((g) => g.name),
    trailerUrl: pickTrailer(d.videos?.results ?? []),
    providers,
    providersLink: regional?.link,
    externalLinks: [
      ...(d.homepage ? [{ label: "Site officiel", url: d.homepage }] : []),
      { label: "Fiche TMDB", url: `https://www.themoviedb.org/${kind}/${id}` },
    ],
    totalUnits: kind === "tv" ? (d.number_of_episodes ?? null) : undefined,
    seasons: kind === "tv" ? mapSeasons(d.seasons ?? []) : undefined,
    ongoing: kind === "tv" ? ["Returning Series", "In Production", "Planned"].includes(d.status ?? "") : false,
  };
}
