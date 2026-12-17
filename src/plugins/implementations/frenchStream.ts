import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';

export const frenchStream: ScraperPlugin = {
  id: 'frenchStream',
  name: 'french-stream.net',
  baseUrl: 'https://french-stream.net',
  supports: ['movie', 'tv'],
  search: async (_q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    return [];
  },
  details: async (_id: string): Promise<MediaDetails> => {
    return {
      source: 'frenchStream',
      kind: 'movie',
      id: _id,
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
  },
  streams: async (_id: string): Promise<StreamSource[]> => {
    return [];
  },
};

export default frenchStream;