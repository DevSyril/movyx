import { describe, expect, it } from "vitest";
import { detailsAnilist, searchAnilist } from "./anilist";
import type { HttpFetch } from "../lib/http";

const gql = (data: unknown): HttpFetch => async () => new Response(JSON.stringify({ data }), { status: 200 });

describe("anilist", () => {
  it("maps animes and strips html", async () => {
    const items = await searchAnilist("one piece", gql({
      Page: {
        media: [
          { id: 21, title: { romaji: "One Piece", english: "ONE PIECE" }, coverImage: { large: "https://img/a.jpg" }, startDate: { year: 1999 }, description: "Gol D. Roger<br><i>pirate</i> &amp; roi" },
        ],
      },
    }));
    expect(items).toEqual([
      { source: "anilist", kind: "anime", id: "21", title: "ONE PIECE", year: 1999, poster: "https://img/a.jpg", overview: "Gol D. Roger pirate & roi" },
    ]);
  });

  it("posts a GraphQL query with the search variable", async () => {
    let body: { query: string; variables: { q: string } } | undefined;
    await searchAnilist("naruto", async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { Page: { media: [] } } }));
    });
    expect(body?.variables.q).toBe("naruto");
    expect(body?.query).toContain("isAdult: false");
    expect(body?.query).toContain("type: ANIME");
  });

  it("anilist details keeps an unknown total and streaming links", async () => {
    const d = await detailsAnilist("21", gql({
      Media: {
        id: 21, title: { romaji: "One Piece", english: null }, coverImage: { large: "c" }, startDate: { year: 1997 },
        description: "x", genres: ["Action"], episodes: null, trailer: null, siteUrl: "https://anilist.co/anime/21",
        externalLinks: [
          { site: "Crunchyroll", url: "https://crunchyroll.com/op", type: "STREAMING" },
          { site: "Twitter", url: "https://x.com/op", type: "SOCIAL" },
        ],
      },
    }));
    expect(d.totalUnits).toBeNull();
    expect(d.providers).toEqual([{ name: "Crunchyroll", type: "flatrate", url: "https://crunchyroll.com/op" }]);
    expect(d.externalLinks).toContainEqual({ label: "Fiche AniList", url: "https://anilist.co/anime/21" });
  });

  it("anilist anime trailer from youtube", async () => {
    const d = await detailsAnilist("21", gql({
      Media: { id: 21, title: { romaji: "OP" }, coverImage: {}, startDate: {}, genres: [], episodes: 1100, trailer: { site: "youtube", id: "abc" }, externalLinks: [], siteUrl: "u" },
    }));
    expect(d.trailerUrl).toBe("https://www.youtube.com/watch?v=abc");
    expect(d.totalUnits).toBe(1100);
  });

  it("characters with their voice, and the technical sheet", async () => {
    const d = await detailsAnilist("154587", gql({
      Media: {
        id: 154587, status: "FINISHED", title: { romaji: "Sousou no Frieren", english: "Frieren" }, duration: 24, averageScore: 90,
        season: "FALL", seasonYear: 2023, studios: { nodes: [{ name: "MADHOUSE" }] },
        staff: { edges: [{ role: "Original Story", node: { name: { full: "Kanehito Yamada" } } }, { role: "Director", node: { name: { full: "Keiichirou Saitou" } } }, { role: "Action Director", node: { name: { full: "Autre" } } }] },
        characters: { edges: [{ node: { name: { full: "Fern" }, image: { medium: "https://img/f.png" } }, voiceActors: [{ name: { full: "Kana Ichinose" } }] }] },
      },
    }));
    expect(d.cast).toEqual([{ name: "Fern", role: "Voix : Kana Ichinose", photo: "https://img/f.png" }]);
    expect(Object.fromEntries(d.facts!.map((f) => [f.label, f.value]))).toEqual({
      Note: "9/10", Studio: "MADHOUSE", "Réalisation": "Keiichirou Saitou", Auteur: "Kanehito Yamada", "Durée d'un épisode": "24 min",
      Diffusion: "Automne 2023", Statut: "Terminé", "Titre original": "Sousou no Frieren",
    });
  });

  it("releasing anime is ongoing", async () => {
    const d = await detailsAnilist("21", gql({
      Media: { id: 21, status: "RELEASING", title: { romaji: "OP" }, coverImage: {}, startDate: {}, genres: [], episodes: null, trailer: null, externalLinks: [], siteUrl: "u" },
    }));
    expect(d.ongoing).toBe(true);
  });
});
