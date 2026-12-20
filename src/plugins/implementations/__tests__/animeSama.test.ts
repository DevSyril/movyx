import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { animeSama } from '../animeSama';
import { setGlobalFetch } from '../../http';
import { animeNode, type AnimeNode } from '../../../media/anilist';

vi.mock('../../../media/anilist', () => ({ animeNode: vi.fn() }));

const HOMEPAGE = `
<!DOCTYPE html>
<html>
<body>
  <div class="containerAjoutsAnimes">
    <div class="as-carte as-carte-anime" data-url="/catalogue/black-clover/" data-nom="Black Clover" data-img="/img/bc.jpg">
      <a class="as-carte-lien" href="/catalogue/black-clover/saison2/vostfr/"></a>
    </div>
    <div class="as-carte as-carte-anime" data-url="/catalogue/one-piece/" data-nom="One Piece" data-img="/img/op.jpg">
      <a class="as-carte-lien" href="/catalogue/one-piece/saison1/vf/"></a>
    </div>
    <div class="as-carte as-carte-anime" data-url="/catalogue/demon-slayer/" data-nom="Demon Slayer" data-img="https://anime-sama.tv/img/ds.jpg">
      <a class="as-carte-lien" href="/catalogue/demon-slayer/saison1/vostfr/"></a>
    </div>
  </div>
</body>
</html>
`;

const DETAILS = `
<!DOCTYPE html>
<html>
<body>
  <h1>Black Clover</h1>
  <span class="year">2017</span>
  <img src="/img/bc.jpg" />
  <div class="synopsis">Dans un monde où la magie est reine, Asta ne possède aucun pouvoir.</div>
  <a href="/genre/action">Action</a>
  <a href="/genre/fantastique">Fantastique</a>
  <a href="/catalogue/black-clover/saison1/vostfr/">Saison 1</a>
  <a href="/catalogue/black-clover/saison2/vostfr/">Saison 2</a>
</body>
</html>
`;

const EPISODE_VOSTFR = `
<script>
  var eps1 = ["lien:1", "lien:2", "lien:3"];
  var eps2 = ["lien:10", "lien:11", "lien:12"];
  var eps3 = ["lien:20", "", "lien:22"];
  var epsMeta = {"1":["ansembed.net"],"2":["ansembed.net"],"3":["ansembed.net",2],"10":["teresapoliticallearn.com"],"11":["teresapoliticallearn.com"],"12":["teresapoliticallearn.com"],"20":["uqload.vc"],"22":["uqload.vc"]};
  var epsJeton = "page.abc.sig";
</script>`;

const EPISODE_VF = `<script>var eps1 = ["lien:30"]; var epsMeta = {"30":["uqload.vc"]}; var epsJeton = "page.vf.sig";</script>`;

const LIENS: Record<string, string> = {
  '1': 'https://ansembed.net/embed-one.html',
  '2': 'https://ansembed.net/embed-two.html',
  '20': 'https://uqload.vc/embed-uq1.html',
  '22': 'https://uqload.vc/embed-uq3.html',
  '30': 'https://uqload.vc/embed-vf1.html',
};

const VIDMOLY = (files: string) =>
  `<script>jwplayer().setup({sources:[{file:"https://cdn.example/hls2/01/code_,${files},.urlset/master.m3u8?t=sig"}]});</script>`;

/** Réponse de la recherche du site. */
const hit = (slug: string, title: string, meta: string, aliases = '') =>
  `<a href="https://anime-sama.tv/catalogue/${slug}/" class="asn-search-result"><img alt="" /><div class="asn-search-result-content"><h3 class="asn-search-result-title"><mark>${title}</mark></h3><p class="asn-search-meta">${meta}</p><p class="asn-search-result-subtitle">${aliases}</p></div></a>`;

const panels = (...list: [string, string][]) =>
  `<script>/* panneauAnime("nom", "saison9/vostfr"); */ ${list.map(([l, f]) => `panneauAnime("${l}", "${f}/vostfr");`).join('')}</script>`;

/** N'importe quel lien mène à une vidéo Uqload nommée d'après son numéro. */
const numbered = (count: number, script = '') =>
  `<script>var eps1 = [${Array.from({ length: count }, (_, i) => `"lien:${1000 + i + 1}"`)}]; var epsJeton = "n"; ${script}</script>`;

const node = (id: number, title: string, more: Partial<AnimeNode> = {}): AnimeNode => ({
  id, format: 'TV', episodes: 12, synonyms: [], title: { romaji: title, english: null }, startDate: { year: 2020 }, relations: { edges: [] }, ...more,
});
const rel = (relationType: string, n: AnimeNode) => ({ relationType, node: { ...n, relations: undefined } });
const anilist = (...nodes: AnimeNode[]) =>
  vi.mocked(animeNode).mockImplementation(async (id) => {
    const found = nodes.find((n) => n.id === id);
    if (!found) throw new Error('inconnu');
    return found;
  });

function site(routes: Record<string, string>, search = '') {
  const mock = vi.fn().mockImplementation((url: string) => {
    const u = new URL(url);
    const link = u.searchParams.get('l') ?? '';
    const body =
      u.pathname === '/api/lien.php'
        ? JSON.stringify({ u: LIENS[link] ?? `https://uqload.vc/embed-${link}.html` })
        : u.pathname === '/template-php/defaut/fetch.php'
          ? search
          : (routes[u.hostname === 'anime-sama.tv' ? u.pathname : url] ?? '<title>Page introuvable</title>');
    return Promise.resolve({ ok: true, text: () => Promise.resolve(body), headers: new Headers() });
  });
  setGlobalFetch(mock);
  return { urls: () => mock.mock.calls.map(([u]) => String(u)) };
}

describe('animeSama plugin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Pas d'attente entre deux requêtes dans les tests.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms !== undefined && ms <= 2_000) queueMicrotask(fn);
      return 0;
    }) as unknown as typeof setTimeout);
  });

  afterEach(() => {
    setGlobalFetch(null);
  });

  describe('search', () => {
    it('returns cards matching the query from the homepage', async () => {
      site({ '/': HOMEPAGE });
      const results = await animeSama.search('black clover', {});
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        source: 'animeSama',
        kind: 'anime',
        id: 'black-clover',
        title: 'Black Clover',
      });
    });

    it('returns every card when the query is empty', async () => {
      site({ '/': HOMEPAGE });
      const results = await animeSama.search('', {});
      expect(results).toHaveLength(3);
      expect(results.map((r) => r.title)).toEqual(['Black Clover', 'One Piece', 'Demon Slayer']);
    });

    it('normalises relative posters to absolute URLs', async () => {
      site({ '/': HOMEPAGE });
      const [onePiece] = await animeSama.search('one piece', {});
      expect(onePiece.poster).toBe('https://anime-sama.tv/img/op.jpg');
    });
  });

  describe('details', () => {
    it('returns title, year, poster, synopsis, genres and seasons', async () => {
      site({ '/catalogue/black-clover/': DETAILS });
      const details = await animeSama.details('black-clover');
      expect(details.title).toBe('Black Clover');
      expect(details.year).toBe(2017);
      expect(details.poster).toBe('https://anime-sama.tv/img/bc.jpg');
      expect(details.overview).toContain('Asta ne possède aucun pouvoir');
      expect(details.genres).toContain('Action');
      expect(details.genres).toContain('Fantastique');
      expect(details.seasons).toHaveLength(2);
      expect(details.seasons![0]).toMatchObject({ number: 1, name: 'Saison 1' });
      expect(details.seasons![1]).toMatchObject({ number: 2, name: 'Saison 2' });
    });

    it('returns an empty shell when the page is missing', async () => {
      site({});
      const details = await animeSama.details('inconnu');
      expect(details.title).toBe('');
      expect(details.genres).toEqual([]);
      expect(details.seasons).toBeUndefined();
    });
  });

  describe('streams : lecteurs', () => {
    const PAGE = '/catalogue/black-clover/saison2/vostfr/';

    it('propose tous les lecteurs lisibles, dans chaque langue', async () => {
      const { urls } = site({
        [PAGE]: EPISODE_VOSTFR,
        '/catalogue/black-clover/saison2/vf/': EPISODE_VF,
        'https://ansembed.net/embed-one.html': VIDMOLY('n,l'),
      });
      const streams = await animeSama.streams('anime:black-clover:2:1');
      expect(streams.map((s) => [s.label, s.type, s.language])).toEqual([
        ['Uqload', 'iframe', 'vostfr'],
        ['Vidmoly', 'hls', 'vostfr'],
        ['Uqload VF', 'iframe', 'fr'],
      ]);
      // L'hébergeur à domaines jetables n'est même pas demandé.
      expect(urls().some((u) => u.endsWith('l=10'))).toBe(false);
    });

    it('Uqload : la page donnée est le lecteur, chargé sans Referer', async () => {
      const { urls } = site({ [PAGE]: EPISODE_VOSTFR });
      const uqload = (await animeSama.streams('anime:black-clover:2:1')).find((s) => s.label === 'Uqload');
      expect(uqload).toMatchObject({ type: 'iframe', noReferrer: true });
      expect(uqload!.url).toContain('https://uqload.vc/embed-uq1.html?');
      expect(urls().some((u) => u.startsWith('https://uqload.vc'))).toBe(false);
    });

    it('Vidmoly : flux direct et sa qualité', async () => {
      site({ [PAGE]: EPISODE_VOSTFR, 'https://ansembed.net/embed-two.html': VIDMOLY('l') });
      // Épisode 2 : absent d'Uqload, la case vide ne décale pas les suivants.
      expect(await animeSama.streams('anime:black-clover:2:2')).toEqual([
        expect.objectContaining({ label: 'Vidmoly', type: 'hls', quality: '480p', referrer: 'https://ansembed.net/embed-two.html' }),
      ]);
    });

    it('écarte une vidéo supprimée', async () => {
      site({ [PAGE]: EPISODE_VOSTFR });
      const streams = await animeSama.streams('anime:black-clover:2:3');
      expect(streams.map((s) => s.url.split('?')[0])).toEqual(['https://uqload.vc/embed-uq3.html']);
    });

    it('prend la VA seulement à défaut', async () => {
      site({ '/catalogue/black-clover/saison2/va/': EPISODE_VF });
      const streams = await animeSama.streams('anime:black-clover:2:1');
      expect(streams).toHaveLength(1);
      expect(streams[0]).toMatchObject({ label: 'Uqload VA' });
      expect(streams[0].language).toBeUndefined();
    });

    it('[] pour un épisode absent ou une page inconnue', async () => {
      site({ [PAGE]: EPISODE_VOSTFR });
      expect(await animeSama.streams('anime:black-clover:2:99')).toEqual([]);
      expect(await animeSama.streams('anime:inconnu:1:1')).toEqual([]);
    });
  });

  describe('streams : depuis un id AniList', () => {
    const played = async (id: number, episode: number) =>
      (await animeSama.streams(`anime:${id}:1:${episode}`)).map((s) => s.url.split('?')[0]);
    const video = (n: number) => [`https://uqload.vc/embed-${1000 + n}.html`];

    it('retient le titre identique, pas le premier résultat', async () => {
      anilist(node(101, 'Shingeki no Kyojin'));
      const { urls } = site(
        { '/catalogue/snk/': panels(['Saison 1', 'saison1']), '/catalogue/snk/saison1/vostfr/': numbered(25) },
        hit('junior', 'Junior High-school', 'Anime · 2015', 'Attack on Titan Junior High') + hit('snk', 'Shingeki no Kyojin', 'Anime · Scans · 2013'),
      );
      expect(await played(101, 3)).toEqual(video(3));
      expect(urls().some((u) => u.includes('/catalogue/101'))).toBe(false);
    });

    it('seconde partie d\'une saison : à la suite de la première', async () => {
      const s1 = node(201, 'Titan');
      const s3 = node(203, 'Titan Season 3', { relations: { edges: [rel('PREQUEL', s1)] } });
      anilist(s1, s3, node(204, 'Titan Season 3 Part 2', { relations: { edges: [rel('PREQUEL', s3)] } }));
      site(
        { '/catalogue/titan/': panels(['Saison 1', 'saison1'], ['Saison 3', 'saison3']), '/catalogue/titan/saison3/vostfr/': numbered(22) },
        hit('titan', 'Titan', 'Anime · 2020'),
      );
      expect(await played(204, 1)).toEqual(video(13));
    });

    it('seconde partie que le site sépare : numérotée depuis 1', async () => {
      const a = node(301, 'Mushoku Season 2');
      anilist(a, node(302, 'Mushoku Season 2 Part 2', { relations: { edges: [rel('PREQUEL', a)] } }));
      site(
        { '/catalogue/mushoku/': panels(['Saison 2 Partie 1', 'saison2-1'], ['Saison 2 Partie 2', 'saison2-2']), '/catalogue/mushoku/saison2-2/vostfr/': numbered(12) },
        hit('mushoku', 'Mushoku Season 2', 'Anime · 2020'),
      );
      expect(await played(302, 4)).toEqual(video(4));
    });

    it('sagas numérotées d\'un trait', async () => {
      anilist(node(401, 'One Piece', { episodes: null }));
      site(
        { '/catalogue/one-piece/': panels(['Saga 1 [Episode 1 à 61]', 'saison1'], ['Saga 2 [Episode 62 à ...]', 'saison2']), '/catalogue/one-piece/saison2/vostfr/': numbered(20, 'resetListe();finirListeOP(62);') },
        hit('one-piece', 'One Piece', 'Anime · 2020'),
      );
      expect(await played(401, 64)).toEqual(video(3));
    });

    it('un épisode spécial intercalé ne décale pas les suivants', async () => {
      anilist(node(501, 'Special'));
      site(
        { '/catalogue/special/': panels(['Saison 1', 'saison1']), '/catalogue/special/saison1/vostfr/': numbered(5, "/* creerListe(debut, fin); */ resetListe();creerListe(1, 2);newSP('SP');finirListe(3);") },
        hit('special', 'Special', 'Anime · 2020'),
      );
      expect(await played(501, 3)).toEqual(video(4));
    });

    it('aucun lecteur plutôt qu\'un mauvais épisode : film, ou deux arcs pour une même saison', async () => {
      const arc = node(602, 'KnY Train', { synonyms: ['KnY 2'] });
      const root = node(601, 'KnY');
      const next = node(603, 'KnY Yuukaku', { synonyms: ['KnY 2'] });
      arc.relations = { edges: [rel('PREQUEL', root), rel('SEQUEL', next)] };
      anilist(root, arc, node(604, 'KnY Movie', { format: 'MOVIE' }));
      site(
        { '/catalogue/kny/': panels(['Saison 2', 'saison2']), '/catalogue/kny/saison2/vostfr/': numbered(11) },
        hit('kny', 'KnY', 'Anime · 2020'),
      );
      expect(await played(602, 1)).toEqual([]);
      expect(await played(604, 1)).toEqual([]);
    });

    it('une suite qui a sa propre fiche y commence à la saison 1', async () => {
      const naruto = node(701, 'Naruto');
      anilist(naruto, node(702, 'Naruto Shippuuden', { relations: { edges: [rel('PREQUEL', naruto)] } }));
      site(
        { '/catalogue/shippuden/': panels(['Saison 1', 'saison1']), '/catalogue/shippuden/saison1/vostfr/': numbered(30) },
        hit('naruto', 'Naruto', 'Anime · 2020') + hit('shippuden', 'Naruto Shippuuden', 'Anime · 2020'),
      );
      expect(await played(702, 5)).toEqual(video(5));
    });
  });
});
