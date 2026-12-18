import { describe, it, expect } from 'vitest';
import { vidy } from '../vidy';

describe('vidy.streams', () => {
  it('builds an embed URL from a kind:tmdbId id', async () => {
    const streams = await vidy.streams('movie:550');
    expect(streams).toHaveLength(1);
    expect(streams[0].url).toBe('https://www.vidy.st/movie/550');
    expect(streams[0].type).toBe('iframe');
  });

  it('builds a tv embed URL', async () => {
    const streams = await vidy.streams('tv:1399');
    expect(streams[0].url).toBe('https://www.vidy.st/tv/1399/1/1');
  });

  it('returns no stream for an id without a kind prefix', async () => {
    expect(await vidy.streams('550')).toEqual([]);
  });

  it('uses the requested season and episode', async () => {
    expect((await vidy.streams('tv:1399:3:7'))[0].url).toBe('https://www.vidy.st/tv/1399/3/7');
  });

  it('uses the requested anime episode', async () => {
    expect((await vidy.streams('anime:21:1:12'))[0].url).toBe('https://www.vidy.st/anime/21/12');
  });
});
