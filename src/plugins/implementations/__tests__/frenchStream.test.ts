import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { frenchStream } from '../frenchStream';
import { setGlobalFetch } from '../../http';

const FRENCH_STREAM_SEARCH_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="films-list">
    <div class="film" data-id="999">
      <a href="/film/999-le-fabuleux-destin-damelie-poulain">
        <img data-src="https://french-stream.net/poster/amelie.jpg" alt="Le Fabuleux Destin d'Amélie Poulain" />
        <h3>Le Fabuleux Destin d'Amélie Poulain</h3>
        <span class="year">2001</span>
      </a>
    </div>
    <div class="film" data-id="888">
      <a href="/serie/888-lupin">
        <img data-src="https://french-stream.net/poster/lupin.jpg" alt="Lupin" />
        <h3>Lupin</h3>
        <span class="year">2021</span>
      </a>
    </div>
  </div>
</body>
</html>
`;

const FRENCH_STREAM_DETAILS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="movie-info">
    <h1>Le Fabuleux Destin d'Amélie Poulain</h1>
    <span class="year">2001</span>
    <img src="https://french-stream.net/poster/amelie.jpg" />
    <div class="synopsis">Amélie, a young waitress, decides to change the lives of those around her.</div>
    <div class="genres">
      <a href="/genre/comedie">Comédie</a>
      <a href="/genre/romance">Romance</a>
    </div>
    <div class="seasons">
      <div class="season">Film complet</div>
    </div>
  </div>
</body>
</html>
`;

const FRENCH_STREAM_STREAMS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="player-wrapper">
    <div class="server" data-server="uptobox">
      <iframe src="https://uptobox.com/iframe/abc123" allowfullscreen></iframe>
      <span class="quality">1080p</span>
    </div>
    <div class="server" data-server="1fichier">
      <iframe src="https://1fichier.com/iframe/def456" allowfullscreen></iframe>
      <span class="quality">720p</span>
    </div>
  </div>
</body>
</html>
`;

const UPTOBOX_EMBED_HTML = `
<!DOCTYPE html>
<html>
<body>
  <video src="https://cdn.uptobox.com/stream/abc123/master.m3u8"></video>
</body>
</html>
`;

const FICHIER_EMBED_HTML = `
<!DOCTYPE html>
<html>
<body>
  <source src="https://cdn.1fichier.com/stream/def456/master.m3u8" type="application/x-mpegURL">
</body>
</html>
`;

function createMockFetch(html: string, embedHtmls: Record<string, string> = {}) {
  return vi.fn().mockImplementation((url: string) => {
    if (url.includes('uptobox.com')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(embedHtmls['uptobox'] || UPTOBOX_EMBED_HTML),
        headers: new Headers(),
      });
    }
    if (url.includes('1fichier.com')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(embedHtmls['1fichier'] || FICHIER_EMBED_HTML),
        headers: new Headers(),
      });
    }
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve(html),
      headers: new Headers(),
    });
  });
}

describe('frenchStream plugin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setGlobalFetch(null);
  });

  it('search returns MediaItem[] from HTML', async () => {
    const mockFetch = createMockFetch(FRENCH_STREAM_SEARCH_HTML);
    setGlobalFetch(mockFetch);

    const results = await frenchStream.search('amelie', {});
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].title).toBe('Le Fabuleux Destin d\'Amélie Poulain');
    expect(results[0].source).toBe('frenchStream');
    expect(results[0].id).toBe('999');
    expect(results[0].year).toBe(2001);
    expect(results[0].poster).toContain('amelie.jpg');
  });

  it('search returns both movies and series', async () => {
    const mockFetch = createMockFetch(FRENCH_STREAM_SEARCH_HTML);
    setGlobalFetch(mockFetch);

    const results = await frenchStream.search('lupin', {});
    const series = results.find(r => r.title === 'Lupin');
    expect(series).toBeDefined();
    expect(series?.id).toBe('888');
    expect(series?.year).toBe(2021);
  });

  it('details returns MediaDetails with genres', async () => {
    const mockFetch = createMockFetch(FRENCH_STREAM_DETAILS_HTML);
    setGlobalFetch(mockFetch);

    const details = await frenchStream.details('999');
    expect(details.title).toBe('Le Fabuleux Destin d\'Amélie Poulain');
    expect(details.year).toBe(2001);
    expect(details.genres).toContain('Comédie');
    expect(details.genres).toContain('Romance');
    expect(details.overview).toContain('Amélie');
  });

  it('streams returns playable URLs from iframes', async () => {
    const mockFetch = createMockFetch(FRENCH_STREAM_STREAMS_HTML);
    setGlobalFetch(mockFetch);

    const streams = await frenchStream.streams('999');
    expect(streams.length).toBeGreaterThan(0);
    expect(streams[0].type).toMatch(/hls|mp4/);
    const urls = streams.map(s => s.url);
    expect(urls.some(u => u.includes('.m3u8'))).toBe(true);
  });
});