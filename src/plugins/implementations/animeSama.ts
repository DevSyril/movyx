import type { ScraperPlugin, StreamSource, SearchOpts } from '../types';
import type { MediaItem, MediaDetails } from '../../media/types';

export const animeSama: ScraperPlugin = {
  id: 'animeSama',
  name: 'anime-sama.tv',
  baseUrl: 'https://anime-sama.tv',
  supports: ['anime'],
  search: async (_q: string, _opts: SearchOpts): Promise<MediaItem[]> => {
    return [];
  },
  details: async (_id: string): Promise<MediaDetails> => {
    return {
      source: 'animeSama',
      kind: 'anime',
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

export default animeSama;