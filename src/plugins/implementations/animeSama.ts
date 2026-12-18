import type { ScraperPlugin, StreamSource, SearchOpts, MediaKind } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';

const httpClient = createPluginHttpClient('animeSama', 'https://anime-sama.tv');

function parseSearchResults(html: string): MediaItem[] {
  const results: MediaItem[] = [];
  const cardBlockRegex = /<div class="anime-card"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<\/div>\s*<\/div>/g;
  
  let blockMatch;
  while ((blockMatch = cardBlockRegex.exec(html)) !== null) {
    const block = blockMatch[0];
    const idMatch = block.match(/data-id="([^"]+)"/);
    const titleMatch = block.match(/<h3>([^<]+)<\/h3>/);
    const posterMatch = block.match(/<img[^>]+src="([^"]+)"/);
    const yearMatch = block.match(/<span class="year">(\d{4})<\/span>/);
    
    const id = idMatch?.[1];
    const title = titleMatch?.[1]?.trim();
    const poster = posterMatch?.[1];
    const yearStr = yearMatch?.[1];
    
    if (id && title) {
      results.push({
        source: 'animeSama',
        kind: 'anime',
        id,
        title,
        year: yearStr ? parseInt(yearStr, 10) : undefined,
        poster: poster?.startsWith('http') ? poster : poster ? `https://anime-sama.tv${poster}` : undefined,
      });
    }
  }
  return results;
}

function parseDetails(html: string, id: string): MediaDetails {
  const titleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
  const yearMatch = html.match(/<span class="year">(\d{4})<\/span>/);
  const posterMatch = html.match(/<img[^>]+src="([^"]+)"/);
  const synopsisMatch = html.match(/<div class="synopsis">([^<]+)<\/div>/);
  
  const genres: string[] = [];
  const genresContainerMatch = html.match(/<div class="genres">([\s\S]*?)<\/div>/);
  if (genresContainerMatch) {
    const genresHtml = genresContainerMatch[1];
    const genreRegex = /<span>([^<]+)<\/span>/g;
    let genreMatch;
    while ((genreMatch = genreRegex.exec(genresHtml)) !== null) {
      const genre = genreMatch[1].trim();
      if (genre && !genre.match(/^\d+$/)) {
        genres.push(genre);
      }
    }
  }

  return {
    source: 'animeSama',
    kind: 'anime',
    id,
    title: titleMatch?.[1]?.trim() || '',
    year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
    poster: posterMatch?.[1]?.startsWith('http') ? posterMatch[1] : posterMatch?.[1] ? `https://anime-sama.tv${posterMatch[1]}` : undefined,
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

const HOST_PATTERNS: Record<string, { pattern: RegExp }> = {
  filemoon: { pattern: /filemoon\.(to|sx|in)/ },
  streamwish: { pattern: /streamwish\.(to|com)/ },
  voe: { pattern: /voe\.sx/ },
  upstream: { pattern: /upstream\.(to|com)/ },
  doodstream: { pattern: /dood\.(stream|watch|to)/ },
};

function extractHostFromUrl(url: string): string | null {
  for (const [host, config] of Object.entries(HOST_PATTERNS)) {
    if (config.pattern.test(url)) {
      return host;
    }
  }
  return null;
}

async function fetchHostStreams(hostUrl: string, hostName: string): Promise<StreamSource[]> {
  try {
    const html = await httpClient.getHtml(hostUrl);
    
    const m3u8Matches = html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/g) || [];
    const mp4Matches = html.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/g) || [];
    
    const streams: StreamSource[] = [];
    
    for (const url of m3u8Matches) {
      streams.push({
        url,
        quality: 'Auto',
        type: 'hls',
        referrer: hostUrl,
      });
    }
    
    for (const url of mp4Matches) {
      streams.push({
        url,
        quality: 'Auto',
        type: 'mp4',
        referrer: hostUrl,
      });
    }
    
    if (streams.length === 0) {
      const iframeMatch = html.match(/<iframe[^>]+src="([^"]+)"/i);
      if (iframeMatch) {
        const nestedUrl = iframeMatch[1];
        const nestedStreams = await fetchHostStreams(nestedUrl, hostName);
        streams.push(...nestedStreams);
      }
    }
    
    return streams.map(s => ({ ...s, quality: hostName }));
  } catch {
    return [];
  }
}

export const animeSama: ScraperPlugin = {
  id: 'animeSama',
  name: 'anime-sama.tv',
  baseUrl: 'https://anime-sama.tv',
  supports: ['anime'],
  detailPath: (id: string, _kind: MediaKind) => `/anime/${id}`,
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
      const html = await httpClient.getHtml(`/anime/${id}`);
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
      const html = await httpClient.getHtml(`/episode/${id}`);
      
      const hostRegex = /<div class="host"[^>]*data-host="([^"]+)"[^>]*>[\s\S]*?<iframe[^>]+src="([^"]+)"[\s\S]*?<span class="quality">([^<]+)<\/span>/g;
      const streams: StreamSource[] = [];
      
      let match;
      while ((match = hostRegex.exec(html)) !== null) {
        const [, hostName, iframeUrl, quality] = match;
        const hostStreams = await fetchHostStreams(iframeUrl, hostName);
        streams.push(...hostStreams.map(s => ({ ...s, quality: quality.trim() || s.quality })));
      }
      
      if (streams.length === 0) {
        const iframeMatches = html.match(/<iframe[^>]+src="([^"]+)"/g);
        if (iframeMatches) {
          for (const iframeMatch of iframeMatches) {
            const urlMatch = iframeMatch.match(/src="([^"]+)"/);
            if (urlMatch) {
              const hostName = extractHostFromUrl(urlMatch[1]) || 'unknown';
              const hostStreams = await fetchHostStreams(urlMatch[1], hostName);
              streams.push(...hostStreams);
            }
          }
        }
      }
      
      return streams;
    } catch {
      return [];
    }
  },
};

export default animeSama;
