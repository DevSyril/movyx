import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';
import { createPluginHttpClient } from '../http';

const httpClient = createPluginHttpClient('movySx', 'https://movy.sx');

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
    } catch {
      // Ignore iframe fetch errors
    }
  }

  const directM3u8 = html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/);
  if (directM3u8) return directM3u8[0];
  
  const directMp4 = html.match(/https?:\/\/[^"'\s]+\.mp4[^"'\s]*/);
  if (directMp4) return directMp4[0];

  return null;
}

function buildPlayerUrl(kind: 'movie' | 'tv', tmdbId: string): string {
  return kind === 'tv' ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
}

function buildDetailUrl(kind: 'movie' | 'tv', tmdbId: string): string {
  return kind === 'tv' ? `/serie/${tmdbId}` : `/film/${tmdbId}`;
}

export const movySx: ScraperPlugin = {
  id: 'movySx',
  name: 'movy.sx',
  baseUrl: 'https://movy.sx',
  supports: ['movie', 'tv'],
  tauriOnly: true,
  search: async (_q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    return [];
  },
  details: async (id: string): Promise<MediaDetails> => {
    const [kindPart, tmdbId] = id.split(':');
    const kind = (kindPart === 'tv' ? 'tv' : 'movie') as 'movie' | 'tv';
    
    try {
      const url = buildDetailUrl(kind, tmdbId);
      const html = await httpClient.getHtml(url);
      
      if (isCloudflareChallenge(html)) {
        return {
          source: 'movySx',
          kind,
          id: tmdbId,
          title: '',
          year: undefined,
          poster: undefined,
          overview: undefined,
          genres: [],
          trailerUrl: undefined,
          providers: [],
          providersLink: undefined,
          externalLinks: [{ label: 'Ouvrir sur movy.sx', url: `https://movy.sx${url}` }],
          totalUnits: undefined,
          ongoing: undefined,
        };
      }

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

      return {
        source: 'movySx',
        kind,
        id: tmdbId,
        title: titleMatch?.[1]?.trim() || '',
        year: yearMatch ? parseInt(yearMatch[1], 10) : undefined,
        poster: posterMatch?.[1]?.startsWith('http') ? posterMatch[1] : posterMatch?.[1] ? `https://movy.sx${posterMatch[1]}` : undefined,
        overview: synopsisMatch?.[1]?.trim(),
        genres,
        trailerUrl: undefined,
        providers: [],
        providersLink: undefined,
        externalLinks: [{ label: 'Ouvrir sur movy.sx', url: `https://movy.sx${url}` }],
        totalUnits: undefined,
        ongoing: undefined,
      };
    } catch {
      return {
        source: 'movySx',
        kind,
        id: tmdbId,
        title: '',
        year: undefined,
        poster: undefined,
        overview: undefined,
        genres: [],
        trailerUrl: undefined,
        providers: [],
        providersLink: undefined,
        externalLinks: [{ label: 'Ouvrir sur movy.sx', url: `https://movy.sx${buildDetailUrl(kind, tmdbId)}` }],
        totalUnits: undefined,
        ongoing: undefined,
      };
    }
  },
  streams: async (id: string): Promise<StreamSource[]> => {
    const [kindPart, tmdbId] = id.split(':');
    const kind = (kindPart === 'tv' ? 'tv' : 'movie') as 'movie' | 'tv';
    
    try {
      const url = buildPlayerUrl(kind, tmdbId);
      const html = await httpClient.getHtml(url);
      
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