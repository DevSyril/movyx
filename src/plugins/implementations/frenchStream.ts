import type { ScraperPlugin, StreamLanguage, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';
import { frenchstreamTmdbMap } from '../data/frenchstream-tmdb-map';
import { getCachedNewsid, setCachedNewsid } from '../lib/newsid-cache';

const httpClient = createPluginHttpClient('frenchStream', 'https://french-stream.net');

/** Ordre de priorité des langues (le JS cherche vf, puis vostfr, puis vo). */
const LANGUAGE_ORDER = ['vf', 'vostfr', 'vo'] as const;
/** Ordre de priorité des hébergeurs. Leurs domaines doivent être autorisés dans
 *  src-tauri/src/guard.rs, sinon le lecteur reste blanc. Écartés : « premium » (réservé
 *  aux abonnés du site), voe et filmoon (redirigent vers des domaines jetables, impossibles
 *  à autoriser sans ouvrir la porte aux pubs), netu (redirige vers une pub). */
const HOSTER_ORDER = ['vidzy', 'mov', 'uqload', 'dood'] as const;
/** Versions d'un film ; « default » répète le plus souvent l'une des autres. */
const FILM_VERSIONS = ['vff', 'vfq', 'vostfr', 'default'] as const;
/** « default » : le lien principal du site, en français (il répète la VFF ou la VFQ). */
const VERSION_LANGUAGE: Record<string, StreamLanguage> = { vf: 'fr', vff: 'fr', vfq: 'fr-CA', vostfr: 'vostfr', vo: 'original', default: 'fr' };
/** Hébergeurs que le site charge sans Referer. */
const NO_REFERRER = new Set<string>(['uqload', 'dood']);

interface FilmPlayers {
  players?: Record<string, Partial<Record<(typeof FILM_VERSIONS)[number], string>>>;
}

interface SeriesCatalog {
  [language: string]: {
    [episode: string]: Record<string, string>;
  };
}

function parseSearchResults(html: string): MediaItem[] {
  const results: MediaItem[] = [];
  const filmBlockRegex = /<div class="film"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<\/div>/g;

  let blockMatch;
  while ((blockMatch = filmBlockRegex.exec(html)) !== null) {
    const block = blockMatch[0];
    const idMatch = block.match(/data-id="([^"]+)"/);
    const titleMatch = block.match(/<h3>([^<]+)<\/h3>/);
    const posterMatch = block.match(/<img[^>]+data-src="([^"]+)"/);
    const yearMatch = block.match(/<span class="year">(\d{4})<\/span>/);
    const linkMatch = block.match(/<a href="\/(film|serie)\/([^"]+)"/);

    const id = idMatch?.[1];
    const title = titleMatch?.[1]?.trim();
    const poster = posterMatch?.[1];
    const yearStr = yearMatch?.[1];
    const type = linkMatch?.[1];
    const kind = type === 'serie' ? 'tv' : 'movie';

    if (id && title) {
      results.push({
        source: 'frenchStream',
        kind,
        id,
        title,
        year: yearStr ? parseInt(yearStr, 10) : undefined,
        poster: poster?.startsWith('http') ? poster : poster ? `https://french-stream.net${poster}` : undefined,
      });
    }
  }
  return results;
}

function parseDetails(html: string, id: string, kind: 'movie' | 'tv' = 'movie'): MediaDetails {
  const titleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
  const yearMatch = html.match(/<span class="year">(\d{4})<\/span>/);
  const posterMatch = html.match(/<img[^>]+src="([^"]+)"/);
  const synopsisMatch = html.match(/<div class="synopsis">([^<]+)<\/div>/);

  const genres: string[] = [];
  const genreRegex = /<a href="\/genre\/[^"]+">([^<]+)<\/a>/g;
  let genreMatch;
  while ((genreMatch = genreRegex.exec(html)) !== null) {
    genres.push(genreMatch[1].trim());
  }

  const isTv = kind === 'tv' || html.includes('<div class="seasons">') || html.includes('class="season"');
  const finalKind = isTv ? 'tv' : 'movie';

  return {
    source: 'frenchStream',
    kind: finalKind,
    id,
    title: titleMatch?.[1]?.trim() || '',
    year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
    poster: posterMatch?.[1]?.startsWith('http') ? posterMatch[1] : posterMatch?.[1] ? `https://french-stream.net${posterMatch[1]}` : undefined,
    overview: synopsisMatch?.[1]?.trim(),
    genres,
    trailerUrl: undefined,
    providers: [],
    providersLink: undefined,
    externalLinks: [],
    totalUnits: undefined,
    ongoing: undefined,
  };
}

/** id transmis par l'appelant : `movie:<id>` ou `tv:<id>:<saison>:<episode>` (ou un id nu). */
function parsePluginId(id: string): { kind: 'movie' | 'tv'; tmdbId: string; season: number; episode: number } {
  const [kind, tmdbId, season, episode] = id.split(':');
  if (kind === 'movie' || kind === 'tv') {
    return { kind, tmdbId: tmdbId ?? '', season: Number(season) || 1, episode: Number(episode) || 1 };
  }
  return { kind: 'movie', tmdbId: id, season: 1, episode: 1 };
}

/** Détecte une page de vérification anti-robot (Cloudflare ou équivalent). */
function isVerificationPage(html: string): boolean {
  const lowered = html.toLowerCase();
  return (
    lowered.includes('vérification de votre navigateur') ||
    lowered.includes('just a moment') ||
    lowered.includes('cloudflare') &&
    lowered.includes('checking your browser') ||
    lowered.includes('vérification en cours') ||
    lowered.includes('sécurité') && lowered.includes('cloudflare')
  );
}

/** Erreur levée quand le site renvoie une page de vérification anti-robot. */
class VerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VerificationError';
  }
}
function parseCatalogJs(text: string): SeriesCatalog | null {
  try {
    return JSON.parse(text) as SeriesCatalog;
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as SeriesCatalog;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function pickLanguage(catalog: SeriesCatalog, episode: number): string | null {
  for (const language of LANGUAGE_ORDER) {
    const episodes = catalog[language];
    if (episodes && Object.prototype.hasOwnProperty.call(episodes, String(episode))) {
      return language;
    }
  }
  return null;
}

/** Lecteur intégré d'un hébergeur, ou null si l'adresse n'est pas exploitable. */
function embedStream(hoster: string, embedUrl: unknown, language: string, label: string = hoster): StreamSource | null {
  if (typeof embedUrl !== 'string' || !/^https?:\/\//i.test(embedUrl) || !URL.canParse(embedUrl)) return null;
  const url = new URL(embedUrl);
  url.searchParams.set('autoplay', '1');
  url.searchParams.set('autostart', '1');
  url.searchParams.set('play', '1');
  if (language !== 'vostfr') url.searchParams.set('nosub', '1');
  return {
    url: url.href,
    quality: 'Auto',
    type: 'iframe',
    referrer: embedUrl,
    label,
    language: VERSION_LANGUAGE[language],
    ...(NO_REFERRER.has(hoster) && { noReferrer: true }),
  };
}

/** Trouve le newsid d'un titre à partir de son id TMDB. Le site classe ses fiches par
 *  tag `f-<id>` (films) et `s-<id>` (séries, une fiche par saison). */
async function resolveNewsid(kind: 'movie' | 'tv', tmdbId: string, season: number): Promise<string | null> {
  const key = kind === 'tv' ? `tv:${tmdbId}:${season}` : `movie:${tmdbId}`;
  // Un cache indisponible ne doit pas empêcher la lecture.
  const known = frenchstreamTmdbMap[key] ?? (await getCachedNewsid(key).catch(() => null));
  if (known) return known;

  const tag = `${kind === 'tv' ? 's' : 'f'}-${encodeURIComponent(tmdbId)}`;
  const html = await httpClient.getHtml(`/index.php?do=xfsearch&xfname=tagz&xf=${tag}`);
  if (isVerificationPage(html)) {
    throw new VerificationError("french-stream.net demande une vérification de votre navigateur. Ouvrez le site dans votre navigateur pour débloquer l'accès.");
  }
  for (const [link] of html.matchAll(/<a\b[^>]*\bshort-poster\b[^>]*>/g)) {
    const newsid = link.match(/[?&;]newsid=(\d+)/)?.[1];
    const cardSeason = Number(link.match(/\balt="[^"]*\bSaison\s+(\d+)/i)?.[1] ?? 1);
    if (newsid && (kind === 'movie' || cardSeason === season)) {
      await setCachedNewsid(key, newsid).catch(() => {});
      return newsid;
    }
  }
  return null;
}

/** Série : catalogue `/static/series/<newsid>.js` (langue → épisode → hébergeur),
 *  documenté dans .method/scenario-lecture.md. */
async function seriesStreams(newsid: string, episode: number): Promise<StreamSource[]> {
  const catalog = parseCatalogJs(await httpClient.getText(`/static/series/${newsid}.js`));
  const language = catalog && pickLanguage(catalog, episode);
  if (!language) return [];
  const entry = catalog[language][String(episode)];
  return HOSTER_ORDER.map((hoster) => embedStream(hoster, entry[hoster], language)).filter((s) => s !== null);
}

/** Film : hébergeur → version, servis par l'API que la fiche appelle. */
async function filmStreams(newsid: string): Promise<StreamSource[]> {
  const { players = {} } = JSON.parse(await httpClient.getText(`/engine/ajax/film_api.php?id=${newsid}`)) as FilmPlayers;
  const streams = new Map<string, StreamSource>();
  for (const hoster of HOSTER_ORDER) {
    for (const version of FILM_VERSIONS) {
      const value = players[hoster]?.[version];
      if (!value) continue;
      const label = version === 'default' ? hoster : `${hoster} ${version.toUpperCase()}`;
      const stream = embedStream(hoster, value, version, label);
      // Même vidéo sous deux versions : on garde la première, la mieux nommée.
      const key = `${hoster}:${value}`;
      if (stream && !streams.has(key)) streams.set(key, stream);
    }
  }
  return [...streams.values()];
}

export const frenchStream: ScraperPlugin = {
  id: 'frenchStream',
  name: 'french-stream.net',
  baseUrl: 'https://french-stream.net',
  supports: ['movie', 'tv'],
  tauriOnly: true,
  search: async (q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    try {
      const searchUrl = `/search/${encodeURIComponent(q)}`;
      const html = await httpClient.getHtml(searchUrl);
      return parseSearchResults(html);
    } catch {
      return [];
    }
  },
  details: async (id: string): Promise<MediaDetails> => {
    try {
      const html = await httpClient.getHtml(`/film/${id}`);
      return parseDetails(html, id, 'movie');
    } catch {
      try {
        const html = await httpClient.getHtml(`/serie/${id}`);
        return parseDetails(html, id, 'tv');
      } catch {
        return {
          source: 'frenchStream',
          kind: 'movie',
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
    }
  },
  streams: async (id: string): Promise<StreamSource[]> => {
    try {
      const { kind, tmdbId, season, episode } = parsePluginId(id);
      const newsid = tmdbId && (await resolveNewsid(kind, tmdbId, season));
      if (!newsid) return [];
      return await (kind === 'tv' ? seriesStreams(newsid, episode) : filmStreams(newsid));
    } catch (e) {
      if (e instanceof VerificationError) {
        return [{
          url: 'https://french-stream.net',
          quality: 'Auto',
          type: 'iframe',
          error: { type: 'cloudflare', message: e.message },
        }];
      }
      return [];
    }
  },
};

export default frenchStream;
