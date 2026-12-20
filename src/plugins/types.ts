import type { MediaItem, MediaDetails, MediaKind } from '../media/types';

export type { MediaKind };

export interface SearchOpts {
  kind?: MediaKind;
  page?: number;
  limit?: number;
}

/** French dub, or the original version, with or without French subtitles ('ja': an anime's). */
export type StreamLanguage = 'fr' | 'fr-CA' | 'vostfr' | 'original' | 'ja';

export interface StreamSource {
  url: string;
  quality: string;
  type: 'hls' | 'mp4' | 'dash' | 'iframe';
  label?: string;
  /** Left out when the source does not say. */
  language?: StreamLanguage;
  headers?: Record<string, string>;
  referrer?: string;
  /** Embedded player that must not see where it is loaded from. */
  noReferrer?: boolean;
  subtitles?: SubtitleTrack[];
  error?: { type: 'cloudflare'; message: string };
}

export interface SubtitleTrack {
  url: string;
  language: string;
  label: string;
  default?: boolean;
}

export interface ScraperPlugin {
  id: string;
  name: string;
  baseUrl: string;
  supports: MediaKind[];
  tauriOnly?: boolean;
  search: (q: string, opts: SearchOpts) => Promise<MediaItem[]>;
  details: (id: string) => Promise<MediaDetails>;
  streams: (id: string) => Promise<StreamSource[]>;
  download?: (
    stream: StreamSource,
    dest: string,
    onProgress: (p: number) => void,
  ) => Promise<void>;
}