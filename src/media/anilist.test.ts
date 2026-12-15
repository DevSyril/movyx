import { describe, expect, it } from "vitest";
import { detailsAnilist, searchAnilist } from "./anilist";
import type { HttpFetch } from "../lib/http";

const gql = (data: unknown): HttpFetch => async () => new Response(JSON.stringify({ data }), { status: 200 });

describe("anilist", () => {
  it("maps anime and manga and strips html", async () => {
    const items = await searchAnilist("one piece", gql({
      Page: {
        media: [
          { id: 21, type: "ANIME", title: { romaji: "One Piece", english: "ONE PIECE" }, coverImage: { large: "https://img/a.jpg" }, startDate: { year: 1999 }, description: "Gol D. Roger<br><i>pirate</i> &amp; roi" },
          { id: 30013, type: "MANGA", title: { romaji: "One Piece", english: null }, coverImage: { large: null }, startDate: { year: null }, description: null },
        ],
      },
    }));
    expect(items).toEqual([
      { source: "anilist", kind: "anime", id: "21", title: "ONE PIECE", year: 1999, poster: "https://img/a.jpg", overview: "Gol D. Roger pirate & roi" },
      { source: "anilist", kind: "manga", id: "30013", title: "One Piece", year: undefined, poster: undefined, overview: undefined },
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
  });

  it("anilist details keeps null chapters and streaming links", async () => {
    const d = await detailsAnilist("30013", gql({
      Media: {
        id: 30013, type: "MANGA", title: { romaji: "One Piece", english: null }, coverImage: { large: "c" }, startDate: { year: 1997 },
        description: "x", genres: ["Action"], episodes: null, chapters: null, trailer: null, siteUrl: "https://anilist.co/manga/30013",
        externalLinks: [
          { site: "Crunchyroll", url: "https://crunchyroll.com/op", type: "STREAMING" },
          { site: "Twitter", url: "https://x.com/op", type: "SOCIAL" },
        ],
      },
    }));
    expect(d.totalUnits).toBeNull();
    expect(d.providers).toEqual([{ name: "Crunchyroll", type: "flatrate", url: "https://crunchyroll.com/op" }]);
    expect(d.externalLinks).toContainEqual({ label: "Fiche AniList", url: "https://anilist.co/manga/30013" });
  });

  it("anilist anime trailer from youtube", async () => {
    const d = await detailsAnilist("21", gql({
      Media: { id: 21, type: "ANIME", title: { romaji: "OP" }, coverImage: {}, startDate: {}, genres: [], episodes: 1100, chapters: null, trailer: { site: "youtube", id: "abc" }, externalLinks: [], siteUrl: "u" },
    }));
    expect(d.trailerUrl).toBe("https://www.youtube.com/watch?v=abc");
    expect(d.totalUnits).toBe(1100);
  });

  it("releasing anime is ongoing", async () => {
    const d = await detailsAnilist("21", gql({
      Media: { id: 21, type: "ANIME", status: "RELEASING", title: { romaji: "OP" }, coverImage: {}, startDate: {}, genres: [], episodes: null, chapters: null, trailer: null, externalLinks: [], siteUrl: "u" },
    }));
    expect(d.ongoing).toBe(true);
  });
});
