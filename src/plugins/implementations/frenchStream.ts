import type { ScraperPlugin, StreamSource, SearchOpts, MediaKind } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';

const httpClient = createPluginHttpClient('frenchStream', 'https://french-stream.net');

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

async function extractStreamFromIframe(iframeUrl: string): Promise<StreamSource[]> {
  try {
    const html = await httpClient.getHtml(iframeUrl);
    const streams: StreamSource[] = [];
    
    const m3u8Matches = html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/g) || [];
    for (const url of m3u8Matches) {
      streams.push({ url, quality: 'Auto', type: 'hls', referrer: iframeUrl });
    }
    
    const mp4Matches = html.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/g) || [];
    for (const url of mp4Matches) {
      streams.push({ url, quality: 'Auto', type: 'mp4', referrer: iframeUrl });
    }
    
    if (streams.length === 0) {
      const nestedIframe = html.match(/<iframe[^>]+src="([^"]+)"/i);
      if (nestedIframe) {
        return extractStreamFromIframe(nestedIframe[1]);
      }
    }
    
    return streams;
  } catch {
    return [];
  }
}

export const frenchStream: ScraperPlugin = {
  id: 'frenchStream',
  name: 'french-stream.net',
  baseUrl: 'https://french-stream.net',
  supports: ['movie', 'tv'],
  detailPath: (id: string, kind: MediaKind) => `/${kind === 'tv' ? 'serie' : 'film'}/${id}`,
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
      let html = '';
      try {
        html = await httpClient.getHtml(`/film/${id}`);
      } catch {
        html = await httpClient.getHtml(`/serie/${id}`);
      }
      
      const serverRegex = /<div class="server"[^>]*data-server="([^"]+)"[^>]*>[\s\S]*?<iframe[^>]+src="([^"]+)"[\s\S]*?<span class="quality">([^<]+)<\/span>/g;
      const streams: StreamSource[] = [];
      
      let match;
      while ((match = serverRegex.exec(html)) !== null) {
        const [, , iframeUrl, quality] = match;
        const serverStreams = await extractStreamFromIframe(iframeUrl);
        streams.push(...serverStreams.map(s => ({ ...s, quality: quality.trim() || s.quality })));
      }
      
      if (streams.length === 0) {
        const iframeMatches = html.match(/<iframe[^>]+src="([^"]+)"/g);
        if (iframeMatches) {
          for (const iframeMatch of iframeMatches) {
            const urlMatch = iframeMatch.match(/src="([^"]+)"/);
            if (urlMatch) {
              const serverStreams = await extractStreamFromIframe(urlMatch[1]);
              streams.push(...serverStreams);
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

export default frenchStream;
