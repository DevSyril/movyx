import { animeNode, type AnimeNode } from '../../media/anilist';

/** Place d'une fiche AniList dans sa série : AniList a une fiche par saison (et par partie
 *  de saison), les sites de streaming une fiche par œuvre. */
export interface AnimePlace {
  /** Première saison : c'est elle qui donne son nom à l'œuvre. */
  root: AnimeNode;
  node: AnimeNode;
  season: number;
  part: number;
  /** Épisodes des parties précédentes de la même saison. */
  offset: number;
  /** La saison est écrite dans le titre, et non déduite de l'ordre des fiches. */
  explicit: boolean;
  hasSequel: boolean;
}

const SERIES = new Set(['TV', 'TV_SHORT', 'ONA']);
const MAX_SEASONS = 15;
const ROMAN: Record<string, number> = { II: 2, III: 3, IV: 4, V: 5 };

const isSeries = (n: AnimeNode) => SERIES.has(n.format ?? '');
const titlesOf = (n: AnimeNode) => [n.title.english, n.title.romaji].filter((t): t is string => !!t);

function seasonIn(text: string): number | null {
  const m = text.match(/\b(?:season|saison)\s*(\d+)/i) ?? text.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/i);
  return m ? Number(m[1]) : null;
}

function first<T>(list: string[], read: (s: string) => T | null): T | null {
  for (const s of list) {
    const value = read(s);
    if (value !== null) return value;
  }
  return null;
}

/** Saison annoncée par la fiche : titre, puis synonymes (« 3rd Season », « JJK3 », « KnY 4 »). */
function statedSeason(n: AnimeNode): number | null {
  const synonyms = n.synonyms ?? [];
  return (
    first(titlesOf(n), seasonIn) ??
    first(titlesOf(n), (t) => ROMAN[t.match(/\s(II|III|IV|V)(?=$|:)/)?.[1] ?? ''] ?? null) ??
    first(synonyms, seasonIn) ??
    first(synonyms, (s) => Number(s.match(/^[A-Za-z]{2,5} ?([2-9])$/)?.[1]) || null)
  );
}

const statedPart = (n: AnimeNode) =>
  first(titlesOf(n), (t) => Number(t.match(/\b(?:part|cour)\s*(\d+)/i)?.[1]) || null) ?? 1;

const related = (n: AnimeNode, type: string) =>
  (n.relations?.edges ?? []).filter((e) => e.relationType === type && isSeries(e.node)).map((e) => e.node);

/** null : film, OAV, ou saison qu'on ne peut pas situer. Mieux vaut aucun lecteur
 *  qu'un lecteur sur le mauvais épisode. */
export async function placeAnime(
  id: number,
  load: (id: number) => Promise<AnimeNode> = animeNode,
): Promise<AnimePlace | null> {
  const node = await load(id);
  if (!isSeries(node)) return null;

  const chain = [node];
  for (;;) {
    const previous = related(chain[0], 'PREQUEL')[0];
    if (!previous || chain.some((n) => n.id === previous.id)) break;
    if (chain.length >= MAX_SEASONS) return null;
    chain.unshift(previous.relations ? previous : await load(previous.id));
  }

  let season = 0;
  let part = 1;
  let offset: number | null = 0;
  let before: AnimeNode | null = null;
  for (const n of chain) {
    const stated = statedSeason(n);
    part = statedPart(n);
    const continues = before !== null && part > 1 && (stated === null || stated === season);
    if (continues) {
      offset = offset === null || before!.episodes == null ? null : offset + before!.episodes;
    } else {
      season = stated ?? season + 1;
      offset = 0;
    }
    before = n;
  }
  if (offset === null) return null;

  // Deux fiches pour la même saison, sans être deux parties (« Train de l'infini » et
  // « Quartier des plaisirs ») : la saison du site est la seconde.
  const sequels = related(node, 'SEQUEL');
  if (season > 1 && sequels.some((s) => statedSeason(s) === season && statedPart(s) === 1)) return null;

  return { root: chain[0], node, season, part, offset, explicit: statedSeason(node) !== null, hasSequel: sequels.length > 0 };
}
