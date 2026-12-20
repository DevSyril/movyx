import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { frenchStream } from '../frenchStream';
import { setGlobalFetch } from '../../http';
import { clearCachedNewsids } from '../../lib/newsid-cache';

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

function createMockFetch(html: string) {
  return vi.fn().mockImplementation(() =>
    Promise.resolve({ ok: true, text: () => Promise.resolve(html), headers: new Headers() }),
  );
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
});

/** Carte telle que la renvoie la page de tag du site (19/12/2026). */
const card = (newsid: number, title: string) =>
  `<span class="film-version"><a href="/index.php?do=xfsearch&amp;xfname=version-serie&amp;xf=VF">VF</a></span>` +
  `<a class="short-poster img-box with-mask" href="/index.php?newsid=${newsid}" alt="${title}"><div style="display:none;"></div></a>`;

const TAG_SERIE = [5, 4, 3, 2, 1].map((n) => card(9560 + n, `Breaking Bad - Saison ${n}`)).join('\n');
const TAG_FILM = card(1022, 'Inception');

const catalog = (c: object) => JSON.stringify({ vf: {}, vostfr: {}, vo: {}, info: {}, ...c });

/** Site simulé : toute adresse absente de `routes` répond comme le site, par une page sans rien d'utile. */
function site(routes: Record<string, string>) {
  const mock = vi.fn().mockImplementation((url: string) => {
    const path = url.replace('https://french-stream.net', '');
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve(routes[path] ?? '<html><title>FRENCH STREAM</title></html>'),
      headers: new Headers(),
    });
  });
  setGlobalFetch(mock);
  return { paths: () => mock.mock.calls.map(([url]) => String(url).replace('https://french-stream.net', '')) };
}

const TAG_SERIE_PATH = '/index.php?do=xfsearch&xfname=tagz&xf=s-1396';
const TAG_FILM_PATH = '/index.php?do=xfsearch&xfname=tagz&xf=f-27205';

describe('frenchStream.streams', () => {
  beforeEach(async () => {
    // Pas d'attente entre deux requêtes dans les tests.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms !== undefined && ms <= 2_000) queueMicrotask(fn);
      return 0;
    }) as unknown as typeof setTimeout);
    await clearCachedNewsids();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    setGlobalFetch(null);
    await clearCachedNewsids();
  });

  describe('série', () => {
    const EP = {
      premium: 'https://fsvid.lol/embed-p.html',
      vidzy: 'https://vidzy.org/embed-v.html',
      uqload: 'https://uqload.vc/embed-u.html',
      netu: 'https://1.multiup.us/e/n',
      voe: 'https://trakx.lol/sydney/newPlayer.php?id=x',
      mov: 'https://api.moviez.ac/serie/1396/1/1?lang=vf',
    };

    it("retrouve le newsid de la saison à partir de l'id TMDB et liste les hébergeurs par priorité", async () => {
      site({ [TAG_SERIE_PATH]: TAG_SERIE, '/static/series/9561.js': catalog({ vf: { '1': EP } }) });
      const streams = await frenchStream.streams('tv:1396:1:1');
      expect(streams.map((s) => s.label)).toEqual(['vidzy', 'mov', 'uqload']);
      expect(streams.every((s) => s.type === 'iframe')).toBe(true);
    });

    it('chaque saison a son propre newsid, y compris en cache', async () => {
      const { paths } = site({
        [TAG_SERIE_PATH]: TAG_SERIE,
        '/static/series/9561.js': catalog({ vf: { '1': { vidzy: 'https://vidzy.org/embed-s1.html' } } }),
        '/static/series/9562.js': catalog({ vf: { '1': { vidzy: 'https://vidzy.org/embed-s2.html' } } }),
      });
      expect((await frenchStream.streams('tv:1396:1:1'))[0].url).toContain('embed-s1');
      expect((await frenchStream.streams('tv:1396:2:1'))[0].url).toContain('embed-s2');
      expect((await frenchStream.streams('tv:1396:1:1'))[0].url).toContain('embed-s1');
      // Une recherche par saison, puis le cache.
      expect(paths().filter((p) => p === TAG_SERIE_PATH)).toHaveLength(2);
    });

    it('ne confond pas la saison 1 et la saison 10', async () => {
      site({
        [TAG_SERIE_PATH]: card(10, 'Série - Saison 10') + card(1, 'Série - Saison 1'),
        '/static/series/1.js': catalog({ vf: { '1': { vidzy: 'https://vidzy.org/embed-s1.html' } } }),
      });
      expect((await frenchStream.streams('tv:1396:1:1'))[0].url).toContain('embed-s1');
    });

    it("ne renvoie rien pour une saison ou une série inconnue, sans prendre l'id TMDB pour un newsid", async () => {
      const { paths } = site({
        [TAG_SERIE_PATH]: TAG_SERIE,
        '/static/series/1396.js': catalog({ vf: { '1': EP } }),
      });
      expect(await frenchStream.streams('tv:1396:9:1')).toEqual([]);
      expect(await frenchStream.streams('tv:4242:1:1')).toEqual([]);
      expect(paths().some((p) => p.startsWith('/static/series/'))).toBe(false);
    });

    it('VF : lecture automatique, sous-titres désactivés', async () => {
      site({ [TAG_SERIE_PATH]: TAG_SERIE, '/static/series/9561.js': catalog({ vf: { '1': EP } }) });
      const { searchParams } = new URL((await frenchStream.streams('tv:1396:1:1'))[0].url);
      expect(Object.fromEntries(searchParams)).toEqual({ autoplay: '1', autostart: '1', play: '1', nosub: '1' });
    });

    it("passe à la VOSTFR, avec sous-titres, quand la VF n'a pas l'épisode", async () => {
      site({
        [TAG_SERIE_PATH]: TAG_SERIE,
        '/static/series/9561.js': catalog({ vf: { '1': EP }, vostfr: { '3': { vidzy: 'https://vidzy.org/embed-vost.html' } } }),
      });
      const streams = await frenchStream.streams('tv:1396:1:3');
      expect(streams).toHaveLength(1);
      expect(streams[0].url).toContain('embed-vost');
      expect(streams[0].url).not.toContain('nosub');
      expect(streams[0].language).toBe('vostfr');
    });

    it("renvoie [] quand aucune langue n'a l'épisode", async () => {
      site({ [TAG_SERIE_PATH]: TAG_SERIE, '/static/series/9561.js': catalog({ vf: { '1': EP } }) });
      expect(await frenchStream.streams('tv:1396:1:99')).toEqual([]);
    });

    it('charge uqload sans Referer, et lui seul', async () => {
      site({ [TAG_SERIE_PATH]: TAG_SERIE, '/static/series/9561.js': catalog({ vf: { '1': EP } }) });
      const streams = await frenchStream.streams('tv:1396:1:1');
      expect(streams.filter((s) => s.noReferrer).map((s) => s.label)).toEqual(['uqload']);
    });
  });

  describe('film', () => {
    const API_PATH = '/engine/ajax/film_api.php?id=1022';

    it('liste les hébergeurs et leurs versions, sans doublon', async () => {
      site({
        [TAG_FILM_PATH]: TAG_FILM,
        [API_PATH]: JSON.stringify({
          players: {
            premium: { default: 'https://fsvid.lol/embed-p.html' },
            uqload: { default: 'https://uqload.vc/embed-a.html', vff: 'https://uqload.vc/embed-a.html', vfq: 'https://uqload.vc/embed-b.html' },
            vidzy: { default: 'https://vidzy.org/embed-a.html', vostfr: 'https://vidzy.org/embed-c.html', vff: 'https://vidzy.org/embed-a.html' },
            dood: { default: 'https://trakx.lol/d00d/newPlayer.php?id=d' },
            mov: { default: 'https://api.moviez.ac/27205' },
          },
        }),
      });
      const streams = await frenchStream.streams('movie:27205');
      expect(streams.map((s) => s.label)).toEqual(['vidzy VFF', 'vidzy VOSTFR', 'mov', 'uqload VFF', 'uqload VFQ', 'dood']);
      expect(streams.map((s) => s.language)).toEqual(['fr', 'vostfr', 'fr', 'fr', 'fr-CA', 'fr']);
      expect(streams.find((s) => s.label === 'vidzy VOSTFR')!.url).not.toContain('nosub');
      expect(streams.filter((s) => s.noReferrer).map((s) => s.label)).toEqual(['uqload VFF', 'uqload VFQ', 'dood']);
    });

    it("écarte les hébergeurs que la fenêtre de l'app ne peut pas charger", async () => {
      const players = {
        voe: { default: 'https://trakx.lol/voe1/newPlayer.php?id=a' },
        filmoon: { default: 'https://filemoon.sx/e/a' },
        netu: { default: 'BafWadqiVSI2' },
      };
      site({ [TAG_FILM_PATH]: TAG_FILM, [API_PATH]: JSON.stringify({ players }) });
      expect(await frenchStream.streams('movie:27205')).toEqual([]);
    });

    it('écarte une adresse qui n\'est pas http(s)', async () => {
      site({ [TAG_FILM_PATH]: TAG_FILM, [API_PATH]: JSON.stringify({ players: { vidzy: { default: 'javascript:alert(1)' } } }) });
      expect(await frenchStream.streams('movie:27205')).toEqual([]);
    });

    it('renvoie [] pour un film absent du site ou une réponse illisible', async () => {
      site({ [TAG_FILM_PATH]: TAG_FILM, [API_PATH]: '<html>403</html>' });
      expect(await frenchStream.streams('movie:27205')).toEqual([]);
      expect(await frenchStream.streams('movie:1')).toEqual([]);
    });
  });
});
