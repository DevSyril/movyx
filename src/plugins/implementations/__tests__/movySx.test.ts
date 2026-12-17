import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { movySx } from '../movySx';
import { setGlobalFetch } from '../../http';

const MOVY_SX_SEARCH_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="films-list">
    <div class="film" data-id="123">
      <a href="/film/123-matrix">
        <img data-src="https://movy.sx/poster/matrix.jpg" alt="Matrix" />
        <h3>Matrix</h3>
        <span class="year">1999</span>
      </a>
    </div>
    <div class="film" data-id="456">
      <a href="/film/456-inception">
        <img data-src="https://movy.sx/poster/inception.jpg" alt="Inception" />
        <h3>Inception</h3>
        <span class="year">2010</span>
      </a>
    </div>
  </div>
</body>
</html>
`;

const MOVY_SX_DETAILS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="movie-details">
    <h1>Matrix</h1>
    <span class="year">1999</span>
    <div class="poster"><img src="https://movy.sx/poster/matrix.jpg" /></div>
    <div class="synopsis">A computer hacker learns about the true nature of reality.</div>
    <div class="genres">
      <a href="/genre/action">Action</a>
      <a href="/genre/sci-fi">Sci-Fi</a>
    </div>
    <div class="seasons">
      <div class="season" data-season="1">
        <h4>Season 1</h4>
        <ul class="episodes">
          <li><a href="/episode/123-1-1">Episode 1</a></li>
          <li><a href="/episode/123-1-2">Episode 2</a></li>
        </ul>
      </div>
    </div>
  </div>
</body>
</html>
`;

const MOVY_SX_STREAMS_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="player-container">
    <iframe src="https://player.movy.sx/embed/abc123" allowfullscreen></iframe>
  </div>
  <script>
    var playerUrl = "https://cdn.movy.sx/stream/abc123/master.m3u8";
  </script>
</body>
</html>
`;

const MOVY_SX_CLOUDFLARE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Just a moment...</title>
  <script src="/cdn-cgi/challenge-platform/h/g/scripts/alpha/invisible.js"></script>
</head>
<body>
  <div id="cf-challenge-running">Checking your browser...</div>
</body>
</html>
`;

function createMockFetch(html: string) {
  return vi.fn().mockResolvedValue({
    ok: true,
    text: () => Promise.resolve(html),
    headers: new Headers(),
  });
}

describe('movySx plugin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setGlobalFetch(null);
  });

  it('search returns MediaItem[] from HTML', async () => {
    const mockFetch = createMockFetch(MOVY_SX_SEARCH_HTML);
    setGlobalFetch(mockFetch);

    const results = await movySx.search('matrix', {});
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].title).toBe('Matrix');
    expect(results[0].source).toBe('movySx');
    expect(results[0].id).toBe('123');
    expect(results[0].year).toBe(1999);
    expect(results[0].poster).toContain('matrix.jpg');
  });

  it('details returns MediaDetails with genres and episodes', async () => {
    const mockFetch = createMockFetch(MOVY_SX_DETAILS_HTML);
    setGlobalFetch(mockFetch);

    const details = await movySx.details('123');
    expect(details.title).toBe('Matrix');
    expect(details.year).toBe(1999);
    expect(details.genres).toContain('Action');
    expect(details.genres).toContain('Sci-Fi');
    expect(details.overview).toContain('computer hacker');
  });

  it('streams returns playable HLS/MP4 URLs', async () => {
    const mockFetch = createMockFetch(MOVY_SX_STREAMS_HTML);
    setGlobalFetch(mockFetch);

    const streams = await movySx.streams('123');
    expect(streams.length).toBeGreaterThan(0);
    expect(streams[0].type).toMatch(/hls|mp4/);
    expect(streams[0].url).toContain('.m3u8');
  });

  it('handles Cloudflare challenge gracefully', async () => {
    const mockFetch = createMockFetch(MOVY_SX_CLOUDFLARE_HTML);
    setGlobalFetch(mockFetch);

    const streams = await movySx.streams('123');
    expect(streams.length).toBe(1);
    expect(streams[0].error).toBeDefined();
    expect(streams[0].error?.type).toBe('cloudflare');
    expect(streams[0].error?.message).toContain('Cloudflare');
  });
});