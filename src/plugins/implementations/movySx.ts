import type { ScraperPlugin, StreamSource, SearchOpts, MediaKind } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';

const httpClient = createPluginHttpClient('movySx', 'https://movy.sx');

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
        source: 'movySx',
        kind,
        id,
        title,
        year: yearStr ? parseInt(yearStr, 10) : undefined,
        poster: poster?.startsWith('http') ? poster : poster ? `https://movy.sx${poster}` : undefined,
      });
    }
  }
  return results;
}

function parseDetails(html: string, id: string): MediaDetails {
  const titleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
  const yearMatch = html.match(/<span class="year">(\d{4})<\/span>/);
  const posterMatch = html.match(/<div class="poster">[\s\S]*?<img[^>]+src="([^"]+)"[\s\S]*?<\/div>/);
  const synopsisMatch = html.match(/<div class="synopsis">([^<]+)<\/div>/);
  
  const genres: string[] = [];
  const genreRegex = /<a href="\/genre\/[^"]+">([^<]+)<\/a>/g;
  let genreMatch;
  while ((genreMatch = genreRegex.exec(html)) !== null) {
    genres.push(genreMatch[1].trim());
  }

  const isTv = html.includes('<div class="seasons">') || html.includes('class="season"') || html.includes('<ul class="episodes">');
  const kind = isTv ? 'tv' : 'movie';

  return {
    source: 'movySx',
    kind,
    id,
    title: titleMatch?.[1]?.trim() || '',
    year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
    poster: posterMatch?.[1]?.startsWith('http') ? posterMatch[1] : posterMatch?.[1] ? `https://movy.sx${posterMatch[1]}` : undefined,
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

function isCloudflareChallenge(html: string): boolean {
  return html.includes('cdn-cgi/challenge-platform') || 
         html.includes('Just a moment') ||
         html.includes('cf-challenge-running');
}

async function extractStreamUrl(html: string): Promise<string | null> {
  const iframeMatch = html.match(/<iframe[^>]+src="([^"]+)"/i);
  if (iframeMatch) {
    const iframeUrl = iframeMatch[1];
    try {
      const iframeHtml = await httpClient.getHtml(iframeUrl);
      const m3u8Match = iframeHtml.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/);
      if (m3u8Match) return m3u8Match[0];
      const mp4Match = iframeHtml.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/);
      if (mp4Match) return mp4Match[0];
      const packedMatch = iframeHtml.match(/eval\(function\(p,a,c,k,e,d\)\{.*?\}\)/s);
      if (packedMatch) {
        const decoded = decodePackedJs(packedMatch[0]);
        const m3u8InDecoded = decoded.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/);
        if (m3u8InDecoded) return m3u8InDecoded[0];
        const mp4InDecoded = decoded.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/);
        if (mp4InDecoded) return mp4InDecoded[0];
      }
      const scriptUrlMatch = iframeHtml.match(/var playerUrl\s*=\s*["']([^"']+)["']/);
      if (scriptUrlMatch) return scriptUrlMatch[1];
    } catch {
      // Ignore iframe fetch errors
    }
  }

  const directM3u8 = html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/);
  if (directM3u8) return directM3u8[0];
  
  const directMp4 = html.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/);
  if (directMp4) return directMp4[0];

  const scriptUrlMatch = html.match(/var playerUrl\s*=\s*["']([^"']+)["']/);
  if (scriptUrlMatch) return scriptUrlMatch[1];

  return null;
}

function decodePackedJs(_packed: string): string {
  return '';
}

export const movySx: ScraperPlugin = {
  id: 'movySx',
  name: 'movy.sx',
  baseUrl: 'https://movy.sx',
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
      return parseDetails(html, id);
    } catch {
      try {
        const html = await httpClient.getHtml(`/serie/${id}`);
        return parseDetails(html, id);
      } catch {
        return {
          source: 'movySx',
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
      const html = await httpClient.getHtml(`/film/${id}`);
      
      if (isCloudflareChallenge(html)) {
        return [{
          url: '',
          quality: 'Auto',
          type: 'hls',
          referrer: 'https://movy.sx',
          error: { type: 'cloudflare', message: 'Cloudflare challenge detected. Please open in browser.' },
        }];
      }
      
      const streamUrl = await extractStreamUrl(html);
      if (!streamUrl) return [];
      
      const type: StreamSource['type'] = streamUrl.includes('.m3u8') ? 'hls' : 'mp4';
      return [{
        url: streamUrl,
        quality: 'Auto',
        type,
        referrer: 'https://movy.sx',
      }];
    } catch {
      return [];
    }
  },
};

export default movySx;
