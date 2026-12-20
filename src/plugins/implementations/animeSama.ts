import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';
import type { AnimeNode } from '../../media/anilist';
import { placeAnime } from '../lib/anime-season';

const httpClient = createPluginHttpClient('animeSama', 'https://anime-sama.tv');

/** Versions proposées, dans l'ordre. La VA (anglaise) ne sert que si les autres manquent. */
const LANGUAGES = ['vostfr', 'vf'] as const;
type Version = (typeof LANGUAGES)[number] | 'va';

/** id transmis par l'appelant : `anime:<id AniList ou slug>:<saison>:<episode>`, ou l'id nu. */
function parsePluginId(id: string): { ref: string; season: number; episode: number } {
  const m = id.match(/^anime:([^:]+):(\d+):(\d+)$/);
  if (m) {
    return { ref: m[1], season: Number(m[2]) || 1, episode: Number(m[3]) || 1 };
  }
  return { ref: id.replace(/^anime:/, ''), season: 1, episode: 1 };
}

function parseSearchResults(html: string, query: string): MediaItem[] {
  const results: MediaItem[] = [];
  const q = query.toLowerCase();
  const cardRegex = /<div class="as-carte[^>]*>([\s\S]*?)<\/div>/g;
  let blockMatch;
  while ((blockMatch = cardRegex.exec(html)) !== null) {
    const block = blockMatch[0];
    const dataUrl = block.match(/data-url="([^"]+)"/)?.[1];
    const dataNom = block.match(/data-nom="([^"]*)"/)?.[1];
    const dataImg = block.match(/data-img="([^"]*)"/)?.[1];

    const slug = dataUrl ? dataUrl.replace(/^\/catalogue\//, '').replace(/\/$/, '') : '';
    const title = dataNom?.trim();
    if (!slug || !title) continue;
    if (q && !title.toLowerCase().includes(q)) continue;

    results.push({
      source: 'animeSama',
      kind: 'anime',
      id: slug,
      title,
      year: undefined,
      poster: dataImg?.startsWith('http')
        ? dataImg
        : dataImg
          ? `https://anime-sama.tv${dataImg}`
          : undefined,
    });
  }
  return results;
}

function parseDetails(html: string, id: string): MediaDetails {
  const titleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
  const yearMatch = html.match(/<span class="year">(\d{4})<\/span>/);
  const posterMatch = html.match(/<img[^>]+src="([^"]+)"/);
  const synopsisMatch = html.match(/<div class="synopsis">([\s\S]*?)<\/div>/);

  const genres: string[] = [];
  const genreRegex = /<a[^>]+href="\/genre\/[^"]*"[^>]*>([^<]+)<\/a>/g;
  let genreMatch;
  while ((genreMatch = genreRegex.exec(html)) !== null) {
    const genre = genreMatch[1].trim();
    if (genre) genres.push(genre);
  }

  const seasons: { number: number; name: string; episodes: number }[] = [];
  const saisonRegex = /href="\/catalogue\/[^"\/]+\/saison(\d+)(?:hs)?\/[^"]*"/g;
  let saisonMatch;
  const seen = new Set<number>();
  while ((saisonMatch = saisonRegex.exec(html)) !== null) {
    const n = Number(saisonMatch[1]);
    if (!seen.has(n)) {
      seen.add(n);
      seasons.push({ number: n, name: `Saison ${n}`, episodes: 0 });
    }
  }

  return {
    source: 'animeSama',
    kind: 'anime',
    id,
    title: titleMatch?.[1]?.trim() || '',
    year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
    poster: posterMatch?.[1]?.startsWith('http')
      ? posterMatch[1]
      : posterMatch?.[1]
        ? `https://anime-sama.tv${posterMatch[1]}`
        : undefined,
    overview: synopsisMatch?.[1]?.replace(/\s+/g, ' ').trim() || undefined,
    genres,
    trailerUrl: undefined,
    providers: [],
    providersLink: undefined,
    externalLinks: [],
    totalUnits: undefined,
    ongoing: undefined,
    seasons: seasons.length > 0 ? seasons : undefined,
  };
}

/* ---------- De la fiche AniList à la page du site ---------- */

interface SearchHit {
  slug: string;
  title: string;
  aliases: string[];
  year?: number;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#0*(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

const normalize = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function parseHits(html: string): SearchHit[] {
  return html
    .split(/<a\b/)
    .slice(1)
    .flatMap((block) => {
      const text = (cls: string) =>
        decodeEntities(block.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)</(?:h3|p)>`))?.[1].replace(/<[^>]+>/g, '') ?? '').trim();
      const slug = block.match(/\/catalogue\/([^/"?]+)/)?.[1];
      const title = text('asn-search-result-title');
      const meta = text('asn-search-meta');
      if (!slug || !title || !/\bAnime\b/.test(meta)) return []; // scans seuls
      return [{ slug, title, aliases: text('asn-search-result-subtitle').split(/,\s*/), year: Number(meta.match(/\b\d{4}\b/)?.[0]) || undefined }];
    });
}

async function searchSite(query: string): Promise<SearchHit[]> {
  const response = await httpClient.fetch('/template-php/defaut/fetch.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ query }).toString(),
  });
  return parseHits(await response.text());
}

const titlesOf = (n: AnimeNode) => [...new Set([n.title.romaji, n.title.english].filter((t): t is string => !!t))];

/** Le premier résultat n'est pas toujours le bon : seul un titre identique est retenu. */
function matchHit(hits: SearchHit[], node: AnimeNode): SearchHit | undefined {
  const year = node.startDate?.year;
  const wanted = new Set(titlesOf(node).map(normalize));
  const exact = hits.filter((h) => [h.title, ...h.aliases].some((t) => wanted.has(normalize(t))));
  const sameYear = exact.find((h) => h.year === year);
  if (exact.length > 0) return sameYear ?? exact.find((h) => wanted.has(normalize(h.title))) ?? exact[0];
  // « Frieren: Beyond Journey's End » peut être rangé sous « Frieren » : l'année doit alors concorder.
  const short = new Set(titlesOf(node).map((t) => normalize(t.split(':')[0])));
  return hits.find((h) => h.year !== undefined && h.year === year && [h.title, ...h.aliases].some((t) => short.has(normalize(t))));
}

async function findWork(node: AnimeNode): Promise<SearchHit | undefined> {
  for (const title of titlesOf(node)) {
    const hit = matchHit(await searchSite(title), node);
    if (hit) return hit;
  }
  return undefined;
}

interface SeasonPanel {
  folder: string;
  season: number;
  part?: number;
  /** One Piece : « Saga 2 Alabasta [Episode 62 à 143] ». */
  range?: { from: number; to: number };
}

function parsePanels(html: string): SeasonPanel[] {
  const live = html.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...live.matchAll(/panneauAnime\("([^"]*)",\s*"([^"/]+)\/[^"]*"\)/g)].flatMap(([, label, folder]) => {
    const m = folder.match(/^saison(\d+)(?:-(\d+))?$/); // ni films, ni OAV, ni versions « hs »
    if (!m) return [];
    const r = label.match(/\[Episodes?\s+(\d+)\s+à\s+(\d+|\.+)\s*\]/i);
    return [{
      folder,
      season: Number(m[1]),
      part: m[2] ? Number(m[2]) : undefined,
      range: r ? { from: Number(r[1]), to: Number(r[2]) || Infinity } : undefined,
    }];
  });
}

/** Où chercher l'épisode : dossier de saison et numéro dans ce dossier. */
interface EpisodePlace {
  slug: string;
  folder: string;
  episode: number;
  /** Numéro du premier épisode du dossier. */
  from: number;
  /** Dossier suivant, quand AniList compte d'un trait ce que le site découpe en saisons. */
  next?: string;
}

interface Work {
  slug: string;
  panels: SeasonPanel[];
  season: number;
  part: number;
  offset: number;
  /** La fiche AniList couvre peut-être plusieurs saisons du site. */
  whole: boolean;
  episodes?: number | null;
}

async function resolveWork(anilistId: number): Promise<Work | null> {
  const place = await placeAnime(anilistId);
  if (!place) return null;
  const { node, root } = place;
  let hit = await findWork(root);
  let { season, part, offset } = place;
  if (node.id !== root.id && !place.explicit && part === 1) {
    // Une suite peut avoir sa propre fiche (Naruto Shippuden) : elle y commence à la saison 1.
    const own = await findWork(node);
    if (own && own.slug !== hit?.slug) {
      hit = own;
      season = 1;
      offset = 0;
    }
  }
  if (!hit) return null;
  const panels = parsePanels(await httpClient.getHtml(`/catalogue/${hit.slug}/`));
  return { slug: hit.slug, panels, season, part, offset, whole: !place.hasSequel, episodes: node.episodes };
}

/** Une œuvre ne change pas d'un épisode à l'autre ; un échec, lui, n'est pas retenu. */
const works = new Map<number, Promise<Work | null>>();

function getWork(anilistId: number): Promise<Work | null> {
  let work = works.get(anilistId);
  if (!work) {
    work = resolveWork(anilistId);
    works.set(anilistId, work);
    const forget = () => works.delete(anilistId);
    work.then((w) => { if (!w || w.panels.length === 0) forget(); }, forget);
  }
  return work;
}

async function locate(anilistId: number, episode: number): Promise<EpisodePlace | null> {
  const work = await getWork(anilistId);
  if (!work) return null;
  const { slug, panels, season, part, offset } = work;

  if (season === 1 && panels.some((p) => p.range)) {
    const n = offset + episode;
    const saga = panels.find((p) => p.range && n >= p.range.from && n <= p.range.to);
    return saga ? { slug, folder: saga.folder, episode: n, from: saga.range!.from } : null;
  }
  const split = panels.find((p) => p.season === season && p.part === part);
  if (split) return { slug, folder: split.folder, episode, from: 1 };
  const panel = panels.find((p) => p.season === season && p.part === undefined);
  if (!panel) return null;
  const next = work.whole && work.episodes && episode <= work.episodes
    ? panels.find((p) => p.season === season + 1 && p.part === undefined)?.folder
    : undefined;
  return { slug, folder: panel.folder, episode: offset + episode, from: 1, next };
}

/* ---------- De la page d'épisodes aux lecteurs ---------- */

/** Hébergeurs lisibles, dans l'ordre. Écartés : VOE et Earnvids (redirigent vers des domaines
 *  jetables, impossibles à autoriser dans guard.rs sans ouvrir la porte aux pubs), et Sendvid
 *  (marqué hors service par le site). */
const HOSTERS = [
  { domain: 'uqload.vc', label: 'Uqload' },
  { domain: 'ansembed.net', label: 'Vidmoly' },
] as const;
type Hoster = (typeof HOSTERS)[number];

const hosterOf = (host: string): Hoster | undefined =>
  HOSTERS.find((h) => host === h.domain || host.endsWith(`.${h.domain}`));

interface EpisodePage {
  token: string;
  /** Un tableau par lecteur ; une case vide est un épisode absent de ce lecteur. */
  readers: (number | null)[][];
  /** Numéro de lien → [hébergeur, 2 si la vidéo est supprimée]. */
  meta: Record<string, [string, number?]>;
  size: number;
  html: string;
}

function parseEpisodePage(html: string): EpisodePage | null {
  const token = html.match(/var\s+epsJeton\s*=\s*["']([^"']+)["']/)?.[1];
  if (!token) return null;
  const readers = [...html.matchAll(/var\s+eps\d+\s*=\s*\[([^\]]*)\]/g)].map(([, list]) =>
    [...list.matchAll(/(["'])(.*?)\1/g)].map(([, , item]) => Number(item.match(/^lien:(\d+)$/)?.[1]) || null),
  );
  let meta: EpisodePage['meta'] = {};
  try {
    meta = JSON.parse(html.match(/var\s+epsMeta\s*=\s*(\{[^}]*\})/)?.[1] ?? '{}');
  } catch {
    // Sans elles, l'hébergeur se lit sur l'adresse du lecteur.
  }
  return { token, readers, meta, size: Math.max(0, ...readers.map((r) => r.length)), html };
}

/** Case de l'épisode dans les tableaux. La page intercale parfois des épisodes spéciaux :
 *  `creerListe(1, 12); newSP('SP'); finirListe(13);`. */
function episodeIndex(page: EpisodePage, episode: number, from: number): number {
  const script = page.html.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const numbers: (number | null)[] = [];
  for (const [, call, a, b] of script.matchAll(/\b(resetListe|creerListe|newSPF?|finirListe(?:OP)?)\(\s*([^,)]*)(?:,\s*([^)]*))?\)/g)) {
    if (call === 'resetListe') numbers.length = 0;
    else if (call.startsWith('newSP')) numbers.push(null);
    else if (/^\d+$/.test(a)) {
      const last = call === 'creerListe' ? Number(b) : Number(a) + page.size - numbers.length - 1;
      for (let n = Number(a); n <= last && numbers.length < page.size; n++) numbers.push(n);
    }
  }
  return numbers.some((n) => n !== null) ? numbers.indexOf(episode) : episode - from;
}

function versionFields(hoster: Hoster, version: Version): Pick<StreamSource, 'label' | 'language'> {
  if (version === 'vostfr') return { label: hoster.label, language: 'vostfr' };
  if (version === 'vf') return { label: `${hoster.label} VF`, language: 'fr' };
  return { label: `${hoster.label} VA` };
}

async function readerStream(page: EpisodePage, link: number, version: Version): Promise<StreamSource | null> {
  try {
    const answer = await httpClient.getText(`/api/lien.php?j=${encodeURIComponent(page.token)}&l=${link}`);
    const embedUrl: unknown = JSON.parse(answer).u;
    if (typeof embedUrl !== 'string' || !/^https:\/\//i.test(embedUrl)) return null;
    const url = new URL(embedUrl);
    const hoster = hosterOf(url.hostname);
    if (!hoster) return null;

    if (hoster.label === 'Uqload') {
      // L'adresse est déjà celle du lecteur, que le site charge sans Referer.
      for (const param of ['autoplay', 'autostart', 'play']) url.searchParams.set(param, '1');
      return { url: url.href, quality: 'Auto', type: 'iframe', referrer: embedUrl, noReferrer: true, ...versionFields(hoster, version) };
    }
    const m3u8 = (await httpClient.getHtml(embedUrl)).match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/)?.[0];
    if (!m3u8) return null;
    const quality = /_,(?:\w,)*n,/.test(m3u8) ? '1080p' : /_,l,/.test(m3u8) ? '480p' : 'Auto';
    return { url: m3u8, quality, type: 'hls', referrer: embedUrl, ...versionFields(hoster, version) };
  } catch {
    return null; // un lecteur en panne ne cache pas les autres
  }
}

async function versionStreams(place: EpisodePlace, version: Version): Promise<StreamSource[]> {
  const load = async (folder: string) =>
    parseEpisodePage(await httpClient.getHtml(`/catalogue/${encodeURIComponent(place.slug)}/${folder}/${version}/`));
  try {
    let page = await load(place.folder);
    if (!page) return []; // version absente du site
    let index = episodeIndex(page, place.episode, place.from);
    if (place.next && (index < 0 || index >= page.size) && place.episode > page.size) {
      const rest = place.episode - page.size;
      page = await load(place.next);
      if (!page) return [];
      index = episodeIndex(page, rest, 1);
    }
    if (index < 0) return [];

    const { readers, meta } = page;
    const links = readers.map((r) => r[index]).filter((l): l is number => {
      if (!l) return false;
      const [host, state] = meta[l] ?? [];
      return state !== 2 && (!host || !!hosterOf(host));
    });
    const found = await Promise.all(links.map((l) => readerStream(page!, l, version)));
    const rank = (s: StreamSource) => HOSTERS.findIndex((h) => s.label?.startsWith(h.label));
    return found.filter((s) => s !== null).sort((a, b) => rank(a) - rank(b));
  } catch {
    return [];
  }
}

export const animeSama: ScraperPlugin = {
  id: 'animeSama',
  name: 'anime-sama.tv',
  baseUrl: 'https://anime-sama.tv',
  supports: ['anime'],
  tauriOnly: true,
  search: async (q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    try {
      const html = await httpClient.getHtml('/');
      return parseSearchResults(html, q);
    } catch {
      return [];
    }
  },
  details: async (id: string): Promise<MediaDetails> => {
    try {
      const html = await httpClient.getHtml(`/catalogue/${encodeURIComponent(id)}/`);
      return parseDetails(html, id);
    } catch {
      return {
        source: 'animeSama',
        kind: 'anime',
        id,
        title: '',
        year: undefined,
        poster: undefined,
        overview: undefined,
        genres: [],
        trailerUrl: undefined,
        providers: [],
        providersLink: undefined,
        externalLinks: [],
        totalUnits: undefined,
        ongoing: undefined,
      };
    }
  },
  streams: async (id: string): Promise<StreamSource[]> => {
    try {
      const { ref, season, episode } = parsePluginId(id);
      const place = /^\d+$/.test(ref)
        ? await locate(Number(ref), episode)
        : { slug: ref, folder: `saison${season}`, episode, from: 1 };
      if (!place) return [];
      const found = (await Promise.all(LANGUAGES.map((v) => versionStreams(place, v)))).flat();
      return found.length > 0 ? found : await versionStreams(place, 'va');
    } catch {
      return [];
    }
  },
};

export default animeSama;
