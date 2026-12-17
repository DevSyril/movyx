import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { animeSama } from '../animeSama';
import { setGlobalFetch } from '../../http';

const ANIME_SAMA_SEARCH_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="anime-list">
    <div class="anime-card" data-id="789">
      <a href="/anime/789-attack-on-titan">
        <img src="https://anime-sama.tv/poster/aot.jpg" alt="Attack on Titan" />
        <h3>Attack on Titan</h3>
        <span class="year">2013</span>
      </a>
    </div>
    <div class="anime-card" data-id="101">
      <a href="/anime/101-demon-slayer">
        <img src="https://anime-sama.tv/poster/ds.jpg" alt="Demon Slayer" />
        <h3>Demon Slayer</h3>
        <span class="year">2019</span>
      </a>
    </div>
  </div>
</body>
</html>
`;

const ANIME_SAMA_DETAILS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="anime-info">
    <h1>Attack on Titan</h1>
    <span class="year">2013</span>
    <img src="https://anime-sama.tv/poster/aot.jpg" />
    <div class="synopsis">Humanity fights against giant humanoid Titans.</div>
    <div class="genres">
      <span>Action</span>
      <span>Drama</span>
      <span>Fantasy</span>
    </div>
    <div class="episodes-list">
      <a href="/episode/789-1" class="ep-link">Episode 1</a>
      <a href="/episode/789-2" class="ep-link">Episode 2</a>
      <a href="/episode/789-3" class="ep-link">Episode 3</a>
    </div>
  </div>
</body>
</html>
`;

const ANIME_SAMA_STREAMS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="player-hosts">
    <div class="host" data-host="filemoon">
      <iframe src="https://filemoon.to/e/abc123" allowfullscreen></iframe>
      <span class="quality">1080p</span>
    </div>
    <div class="host" data-host="streamwish">
      <iframe src="https://streamwish.to/e/def456" allowfullscreen></iframe>
      <span class="quality">720p</span>
    </div>
    <div class="host" data-host="voe">
      <iframe src="https://voe.sx/e/ghi789" allowfullscreen></iframe>
      <span class="quality">480p</span>
    </div>
  </div>
</body>
</html>
`;

const FILEMOON_EMBED_HTML = `
<!DOCTYPE html>
<html>
<body>
  <video src="https://cdn.filemoon.to/stream/abc123/master.m3u8"></video>
</body>
</html>
`;

const STREAMWISH_EMBED_HTML = `
<!DOCTYPE html>
<html>
<body>
  <iframe src="https://streamwish.to/e/def456"></iframe>
  <script>
    var source = "https://cdn.streamwish.to/stream/def456/master.m3u8";
  </script>
</body>
</html>
`;

const VOEEMBED_HTML = `
<!DOCTYPE html>
<html>
<body>
  <source src="https://cdn.voe.sx/stream/ghi789/master.m3u8" type="application/x-mpegURL">
</body>
</html>
`;

function createMockFetch(html: string, embedHtmls: Record<string, string> = {}) {
  return vi.fn().mockImplementation((url: string) => {
    if (url.includes('filemoon.to')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(embedHtmls['filemoon'] || FILEMOON_EMBED_HTML),
        headers: new Headers(),
      });
    }
    if (url.includes('streamwish.to')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(embedHtmls['streamwish'] || STREAMWISH_EMBED_HTML),
        headers: new Headers(),
      });
    }
    if (url.includes('voe.sx')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(embedHtmls['voe'] || VOEEMBED_HTML),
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

describe('animeSama plugin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setGlobalFetch(null);
  });

  it('search returns MediaItem[] from HTML', async () => {
    const mockFetch = createMockFetch(ANIME_SAMA_SEARCH_HTML);
    setGlobalFetch(mockFetch);

    const results = await animeSama.search('attack on titan', {});
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].title).toBe('Attack on Titan');
    expect(results[0].source).toBe('animeSama');
    expect(results[0].id).toBe('789');
    expect(results[0].year).toBe(2013);
    expect(results[0].kind).toBe('anime');
  });

  it('details returns MediaDetails with genres and episodes', async () => {
    const mockFetch = createMockFetch(ANIME_SAMA_DETAILS_HTML);
    setGlobalFetch(mockFetch);

    const details = await animeSama.details('789');
    expect(details.title).toBe('Attack on Titan');
    expect(details.year).toBe(2013);
    expect(details.genres).toContain('Action');
    expect(details.genres).toContain('Drama');
    expect(details.genres).toContain('Fantasy');
    expect(details.overview).toContain('Humanity fights');
  });

  it('streams returns multiple StreamSource per host with quality labels', async () => {
    const mockFetch = createMockFetch(ANIME_SAMA_STREAMS_HTML);
    setGlobalFetch(mockFetch);

    const streams = await animeSama.streams('789-1');
    expect(streams.length).toBeGreaterThanOrEqual(3);
    
    const qualities = streams.map(s => s.quality);
    expect(qualities).toContain('1080p');
    expect(qualities).toContain('720p');
    expect(qualities).toContain('480p');
    
    const urls = streams.map(s => s.url);
    expect(urls.some(u => u.includes('.m3u8'))).toBe(true);
  });
});