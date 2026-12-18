import type { MediaItem, MediaDetails, MediaKind } from '../media/types';

export type { MediaKind };

export interface SearchOpts {
  kind?: MediaKind;
  page?: number;
  limit?: number;
}

export interface StreamSource {
  url: string;
  quality: string;
  type: 'hls' | 'mp4' | 'dash';
  headers?: Record<string, string>;
  referrer?: string;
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
  search: (q: string, opts: SearchOpts) => Promise<MediaItem[]>;
  details: (id: string) => Promise<MediaDetails>;
  streams: (id: string) => Promise<StreamSource[]>;
  download?: (
    stream: StreamSource,
    dest: string,
    onProgress: (p: number) => void,
  ) => Promise<void>;
  detailPath?: (id: string, kind: MediaKind) => string;
}
