import { describe, it, expect } from 'vitest';
import { vidy } from '../vidy';

describe('vidy.streams', () => {
  it('builds an embed URL from a kind:tmdbId movie id', async () => {
    const streams = await vidy.streams('movie:550');
    expect(streams).toHaveLength(1);
    expect(streams[0].url).toBe('https://www.vidy.st/movie/550#movyx-lang=original');
    expect(streams[0].type).toBe('iframe');
  });

  it('builds a tv embed URL with season and episode', async () => {
    const streams = await vidy.streams('tv:1399:3:7');
    expect(streams[0].url).toBe('https://www.vidy.st/tv/1399/3/7#movyx-lang=original');
  });

  it('builds an anime embed URL', async () => {
    const streams = await vidy.streams('anime:21:1:12');
    expect(streams[0].url).toBe('https://www.vidy.st/anime/21/12#movyx-lang=original');
  });

  it('returns no stream for an id without a kind prefix', async () => {
    expect(await vidy.streams('550')).toEqual([]);
  });

  it('returns no stream for an id without a tmdb id', async () => {
    expect(await vidy.streams('tv:')).toEqual([]);
  });
});
