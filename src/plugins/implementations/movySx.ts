import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';

export const movySx: ScraperPlugin = {
  id: 'movySx',
  name: 'movy.sx',
  baseUrl: 'https://movy.sx',
  supports: ['movie', 'tv'],
  search: async (_q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    return [];
  },
  details: async (_id: string): Promise<MediaDetails> => {
    return {
      source: 'movySx',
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

export default movySx;