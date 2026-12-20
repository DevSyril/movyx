import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';

const httpClient = createPluginHttpClient('vidy', 'https://vidy.st');

function buildEmbedUrl(kind: 'movie' | 'tv' | 'anime', id: string, season?: number, episode?: number): string {
  switch (kind) {
    case 'movie':
      return `/movie/${id}`;
    case 'tv':
      return `/tv/${id}/${season ?? 1}/${episode ?? 1}`;
    case 'anime':
      return `/anime/${id}/${episode ?? 1}`;
    default:
      return `/movie/${id}`;
  }
}

function parseSearchResults(html: string): MediaItem[] {
  const results: MediaItem[] = [];
  const cardRegex = /<div class="card"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<\/div>\s*<\/div>/g;

  let match;
  while ((match = cardRegex.exec(html)) !== null) {
    const block = match[0];
    const idMatch = block.match(/data-id="([^"]+)"/);
    const titleMatch = block.match(/<h3>([^<]+)<\/h3>/);
    const posterMatch = block.match(/<img[^>]+src="([^"]+)"/);
    const yearMatch = block.match(/<span class="year">(\d{4})<\/span>/);
    const typeMatch = block.match(/data-type="([^"]+)"/);

    const id = idMatch?.[1];
    const title = titleMatch?.[1]?.trim();
    const poster = posterMatch?.[1];
    const yearStr = yearMatch?.[1];
    const kind = (typeMatch?.[1] === 'tv' ? 'tv' : typeMatch?.[1] === 'anime' ? 'anime' : 'movie') as 'movie' | 'tv' | 'anime';

    if (id && title) {
      results.push({
        source: 'vidy',
        kind,
        id,
        title,
        year: yearStr ? parseInt(yearStr, 10) : undefined,
        poster: poster?.startsWith('http') ? poster : poster ? `https://vidy.st${poster}` : undefined,
      });
    }
  }
  return results;
}

function parseDetails(html: string, id: string, kind: 'movie' | 'tv' | 'anime' = 'movie'): MediaDetails {
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  const posterMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
  const descriptionMatch = html.match(/<meta name="description" content="([^"]+)"/);

  return {
    source: 'vidy',
    kind,
    id,
    title: titleMatch?.[1]?.trim() || '',
    year: undefined,
    poster: posterMatch?.[1],
    overview: descriptionMatch?.[1],
    genres: [],
    trailerUrl: undefined,
    providers: [],
    providersLink: undefined,
    externalLinks: [{ label: 'Ouvrir sur Vidy', url: `https://vidy.st${buildEmbedUrl(kind, id)}` }],
    totalUnits: undefined,
    ongoing: undefined,
  };
}

export const vidy: ScraperPlugin = {
  id: 'vidy',
  name: 'vidy.st',
  baseUrl: 'https://vidy.st',
  supports: ['movie', 'tv', 'anime'],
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
    const [kindPart, tmdbId] = id.split(':');
    const kind = (kindPart === 'tv' ? 'tv' : kindPart === 'anime' ? 'anime' : 'movie') as 'movie' | 'tv' | 'anime';

    try {
      const embedUrl = buildEmbedUrl(kind, tmdbId);
      const html = await httpClient.getHtml(embedUrl);

      const titleMatch = html.match(/<title>([^<]+)<\/title>/);
      const posterMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
      const descriptionMatch = html.match(/<meta name="description" content="([^"]+)"/);

      return {
        source: 'vidy',
        kind,
        id: tmdbId,
        title: titleMatch?.[1]?.trim() || '',
        year: undefined,
        poster: posterMatch?.[1],
        overview: descriptionMatch?.[1],
        genres: [],
        trailerUrl: undefined,
        providers: [],
        providersLink: undefined,
        externalLinks: [{ label: 'Ouvrir sur Vidy', url: `https://vidy.st${embedUrl}` }],
        totalUnits: undefined,
        ongoing: undefined,
      };
    } catch {
      return parseDetails('', tmdbId, kind);
    }
  },
  /** id: `kind:tmdbId[:season:episode]` */
  streams: async (id: string): Promise<StreamSource[]> => {
    try {
      const [kindPart, tmdbId, seasonPart, episodePart] = id.split(':');
      const kind = (kindPart === 'tv' ? 'tv' : kindPart === 'anime' ? 'anime' : 'movie') as 'movie' | 'tv' | 'anime';
      const season = Number(seasonPart) || undefined;
      const episode = Number(episodePart) || undefined;

      if (!tmdbId) return [];

      const embedUrl = buildEmbedUrl(kind, tmdbId, season, episode);
      // vidy.st 308-redirects to www.vidy.st; use the canonical host directly.
      // The fragment undoes a dubbed server kept by the player (src-tauri/src/player_language.js),
      // so that it plays the version it is announced with.
      const fullUrl = `https://www.vidy.st${embedUrl}#movyx-lang=original`;
      return [
        {
          url: fullUrl,
          quality: 'Auto',
          type: 'iframe',
          referrer: 'https://vidy.st',
          label: 'vidy',
          language: kind === 'anime' ? 'ja' : 'original',
        },
      ];
    } catch {
      return [];
    }
  },
};

export default vidy;
