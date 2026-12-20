import { ApiError, getJson, type HttpFetch } from "../lib/http";
import { fact, frenchDuration, frenchRating } from "./facts";
import type { Fact, MediaDetails, MediaItem, Person } from "./types";

const ENDPOINT = "https://graphql.anilist.co";

interface AlMedia {
  id: number;
  status?: string | null;
  title: { romaji?: string | null; english?: string | null };
  coverImage?: { large?: string | null };
  bannerImage?: string | null;
  startDate?: { year?: number | null };
  description?: string | null;
  genres?: string[];
  episodes?: number | null;
  trailer?: { site?: string | null; id?: string | null } | null;
  externalLinks?: { site: string; url: string; type?: string | null }[];
  siteUrl?: string;
  duration?: number | null;
  averageScore?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  studios?: { nodes: { name: string }[] };
  staff?: { edges: { role: string; node: { name: { full: string } } }[] };
  characters?: {
    edges: { node: { name: { full: string }; image?: { medium?: string | null } }; voiceActors?: { name: { full: string } }[] }[];
  };
}

const CARD_FIELDS = "id title { romaji english } coverImage { large } bannerImage startDate { year } description(asHtml: false)";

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
    kind: "anime",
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
    `query ($q: String) { Page(perPage: 20) { media(type: ANIME, search: $q, isAdult: false, sort: POPULARITY_DESC) { ${CARD_FIELDS} } } }`,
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

const DETAIL_FIELDS = `duration averageScore season seasonYear
  studios(isMain: true) { nodes { name } }
  staff(perPage: 25, sort: RELEVANCE) { edges { role node { name { full } } } }
  characters(perPage: 20, sort: [ROLE, RELEVANCE]) {
    edges { node { name { full } image { medium } } voiceActors(language: JAPANESE, sort: RELEVANCE) { name { full } } }
  }`;

const STATUS: Record<string, string> = {
  FINISHED: "Terminé",
  RELEASING: "En cours",
  NOT_YET_RELEASED: "À venir",
  CANCELLED: "Annulé",
  HIATUS: "En pause",
};
const SEASON: Record<string, string> = { WINTER: "Hiver", SPRING: "Printemps", SUMMER: "Été", FALL: "Automne" };

function mapCharacters(m: AlMedia): Person[] {
  return (m.characters?.edges ?? []).map(({ node, voiceActors }) => ({
    name: node.name.full,
    role: voiceActors?.[0] ? `Voix : ${voiceActors[0].name.full}` : undefined,
    photo: node.image?.medium ?? undefined,
  }));
}

function mapFacts(m: AlMedia): Fact[] {
  // Some roles carry a detail: "Story & Art (eps 1-3)".
  const staff = (...roles: string[]) =>
    (m.staff?.edges ?? []).filter((e) => roles.includes(e.role.replace(/\s*\(.*$/, ""))).map((e) => e.node.name.full);
  return [
    ...(m.averageScore ? fact("Note", frenchRating(m.averageScore / 10)) : []),
    ...fact("Studio", (m.studios?.nodes ?? []).map((s) => s.name)),
    ...fact("Réalisation", staff("Director")),
    ...fact("Auteur", staff("Original Creator", "Original Story", "Story & Art", "Story")),
    ...fact("Musique", staff("Music")),
    ...fact("Durée d'un épisode", frenchDuration(m.duration)),
    ...fact("Diffusion", m.season && m.seasonYear ? `${SEASON[m.season] ?? ""} ${m.seasonYear}`.trim() : null),
    ...fact("Statut", STATUS[m.status ?? ""]),
    ...(m.title.romaji !== (m.title.english || m.title.romaji) ? fact("Titre original", m.title.romaji) : []),
  ];
}

export async function detailsAnilist(id: string, f?: HttpFetch): Promise<MediaDetails> {
  const { Media: m } = await gql<{ Media: AlMedia }>(
    `query ($id: Int) { Media(id: $id, type: ANIME) { ${CARD_FIELDS} status genres episodes trailer { site id } externalLinks { site url type } siteUrl ${DETAIL_FIELDS} } }`,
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
    totalUnits: m.episodes ?? null,
    cast: mapCharacters(m),
    facts: mapFacts(m),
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
