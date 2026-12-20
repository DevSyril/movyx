import { ApiError, getJson, type HttpFetch } from "../lib/http";
import type { MediaDetails, MediaItem } from "./types";

const ENDPOINT = "https://graphql.anilist.co";

interface AlMedia {
  id: number;
  type: "ANIME" | "MANGA";
  status?: string | null;
  title: { romaji?: string | null; english?: string | null };
  coverImage?: { large?: string | null };
  bannerImage?: string | null;
  startDate?: { year?: number | null };
  description?: string | null;
  genres?: string[];
  episodes?: number | null;
  chapters?: number | null;
  trailer?: { site?: string | null; id?: string | null } | null;
  externalLinks?: { site: string; url: string; type?: string | null }[];
  siteUrl?: string;
}

const CARD_FIELDS = "id type title { romaji english } coverImage { large } bannerImage startDate { year } description(asHtml: false)";

export function stripHtml(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function gql<T>(query: string, variables: Record<string, unknown>, f?: HttpFetch): Promise<T> {
  const res = await getJson<{ data?: T | null; errors?: { message: string; status?: number }[] }>(ENDPOINT, {
    source: "anilist",
    fetch: f,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    },
  });
  if (!res.data) throw new ApiError("anilist", res.errors?.[0]?.status ?? 500, res.errors?.[0]?.message);
  return res.data;
}

function toItem(m: AlMedia): MediaItem {
  return {
    source: "anilist",
    kind: m.type === "MANGA" ? "manga" : "anime",
    id: String(m.id),
    title: m.title.english || m.title.romaji || "Sans titre",
    year: m.startDate?.year ?? undefined,
    poster: m.coverImage?.large ?? undefined,
    backdrop: m.bannerImage ?? undefined,
    overview: m.description ? stripHtml(m.description) : undefined,
  };
}

export async function searchAnilist(q: string, f?: HttpFetch): Promise<MediaItem[]> {
  const data = await gql<{ Page: { media: AlMedia[] } }>(
    `query ($q: String) { Page(perPage: 20) { media(search: $q, isAdult: false, sort: POPULARITY_DESC) { ${CARD_FIELDS} } } }`,
    { q },
    f,
  );
  return data.Page.media.map(toItem);
}

export async function trendingAnilist(f?: HttpFetch): Promise<MediaItem[]> {
  const data = await gql<{ Page: { media: AlMedia[] } }>(
    `query { Page(perPage: 20) { media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ${CARD_FIELDS} } } }`,
    {},
    f,
  );
  return data.Page.media.map(toItem);
}

export interface AnilistDiscoverParams {
  genre?: string;
  season?: string;
  seasonYear?: number;
  sort?: string;
  page?: number;
  perPage?: number;
}

export async function discoverAnilist(
  params: AnilistDiscoverParams = {},
  f?: HttpFetch,
): Promise<{ media: MediaItem[]; pageInfo: { total: number; perPage: number; currentPage: number; lastPage: number } }> {
  const { genre, season, seasonYear, sort = "TRENDING_DESC", page = 1, perPage = 20 } = params;
  
  const filters: string[] = ["type: ANIME", "isAdult: false"];
  if (genre) filters.push(`genre_in: ["${genre}"]`);
  if (season) filters.push(`season: ${season.toUpperCase()}`);
  if (seasonYear) filters.push(`seasonYear: ${seasonYear}`);
  
  const filterStr = filters.join(", ");
  const sortMap: Record<string, string> = {
    "popularity.desc": "POPULARITY_DESC",
    "score.desc": "SCORE_DESC",
    "trending.desc": "TRENDING_DESC",
    "start_date.desc": "START_DATE_DESC",
    "title.romaji": "TITLE_ROMAJI",
  };
  const anilistSort = sortMap[sort] || "TRENDING_DESC";

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { total perPage currentPage lastPage }
        media(${filterStr}, sort: ${anilistSort}) {
          ${CARD_FIELDS}
        }
      }
    }
  `;
  
  const data = await gql<{ Page: { pageInfo: { total: number; perPage: number; currentPage: number; lastPage: number }; media: AlMedia[] } }>(
    query,
    { page, perPage },
    f,
  );
  
  return {
    media: data.Page.media.map(toItem),
    pageInfo: data.Page.pageInfo,
  };
}

export async function detailsAnilist(id: string, f?: HttpFetch): Promise<MediaDetails> {
  const { Media: m } = await gql<{ Media: AlMedia }>(
    `query ($id: Int) { Media(id: $id) { ${CARD_FIELDS} status genres episodes chapters trailer { site id } externalLinks { site url type } siteUrl } }`,
    { id: Number(id) },
    f,
  );
  const item = toItem(m);
  const links = m.externalLinks ?? [];
  return {
    ...item,
    genres: m.genres ?? [],
    trailerUrl: m.trailer?.site === "youtube" && m.trailer.id ? `https://www.youtube.com/watch?v=${m.trailer.id}` : undefined,
    providers: links.filter((l) => l.type === "STREAMING").map((l) => ({ name: l.site, type: "flatrate" as const, url: l.url })),
    externalLinks: [
      ...(m.siteUrl ? [{ label: "Fiche AniList", url: m.siteUrl }] : []),
      ...links.filter((l) => l.type === "INFO").map((l) => ({ label: l.site, url: l.url })),
    ],
    totalUnits: item.kind === "manga" ? (m.chapters ?? null) : (m.episodes ?? null),
    ongoing: m.status === "RELEASING" || m.status === "NOT_YET_RELEASED" || m.status === "HIATUS",
  };
}

/** An anime among the seasons AniList keeps on separate sheets. */
export interface AnimeNode {
  id: number;
  type?: string;
  format?: string | null;
  episodes?: number | null;
  synonyms?: string[];
  title: { romaji?: string | null; english?: string | null };
  startDate?: { year?: number | null };
  relations?: { edges: { relationType: string; node: AnimeNode }[] };
}

/** With its neighbours' own neighbours: walking a series then takes half the requests
 *  (AniList allows 30 a minute). */
export async function animeNode(id: number, f?: HttpFetch): Promise<AnimeNode> {
  const fields = "id type format episodes synonyms title { romaji english } startDate { year }";
  const relations = (inner: string) => `relations { edges { relationType node { ${fields} ${inner} } } }`;
  const { Media } = await gql<{ Media: AnimeNode }>(
    `query ($id: Int) { Media(id: $id, type: ANIME) { ${fields} ${relations(relations(""))} } }`,
    { id },
    f,
  );
  return Media;
}
