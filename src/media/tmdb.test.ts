import { describe, expect, it } from "vitest";
import { detailsTmdb, searchTmdb } from "./tmdb";
import { ApiKeyError, type HttpFetch } from "../lib/http";

const json = (body: unknown, status = 200): HttpFetch => async () => new Response(JSON.stringify(body), { status });

const movieDetails = (providers: Record<string, unknown>) => ({
  id: 438631,
  title: "Dune",
  release_date: "2021-09-15",
  poster_path: "/dune.jpg",
  overview: "Paul Atréides…",
  genres: [{ id: 878, name: "Science-Fiction" }],
  homepage: "https://dune.movie",
  videos: {
    results: [
      { site: "YouTube", type: "Teaser", key: "teaser", iso_639_1: "fr" },
      { site: "YouTube", type: "Trailer", key: "en1", iso_639_1: "en" },
      { site: "YouTube", type: "Trailer", key: "fr1", iso_639_1: "fr" },
    ],
  },
  "watch/providers": { results: providers },
});

describe("searchTmdb", () => {
  it("maps movie and tv, drops person", async () => {
    const items = await searchTmdb("dune", "KEY", json({
      results: [
        { media_type: "movie", id: 1, title: "Dune", release_date: "2021-09-15", poster_path: "/a.jpg", overview: "o" },
        { media_type: "tv", id: 2, name: "Dune: Prophecy", first_air_date: "2024-11-17", poster_path: null },
        { media_type: "person", id: 3, name: "Zendaya" },
      ],
    }));
    expect(items).toEqual([
      { source: "tmdb", kind: "movie", id: "1", title: "Dune", year: 2021, poster: "https://image.tmdb.org/t/p/w342/a.jpg", overview: "o" },
      { source: "tmdb", kind: "tv", id: "2", title: "Dune: Prophecy", year: 2024, poster: undefined, overview: undefined },
    ]);
  });

  it("sends key, query and french language", async () => {
    let called = "";
    await searchTmdb("le seigneur", "KEY", async (url) => { called = url; return new Response('{"results":[]}'); });
    const u = new URL(called);
    expect(u.pathname).toBe("/3/search/multi");
    expect(u.searchParams.get("api_key")).toBe("KEY");
    expect(u.searchParams.get("query")).toBe("le seigneur");
    expect(u.searchParams.get("language")).toBe("fr-FR");
  });

  it("throws ApiKeyError on 401", async () => {
    await expect(searchTmdb("x", "BAD", json({}, 401))).rejects.toBeInstanceOf(ApiKeyError);
  });
});

describe("detailsTmdb", () => {
  it("picks FR providers with types", async () => {
    const d = await detailsTmdb("movie", "438631", "KEY", "FR", json(movieDetails({
      US: { flatrate: [{ provider_name: "Max", logo_path: "/max.png" }] },
      FR: {
        link: "https://www.themoviedb.org/movie/438631/watch?locale=FR",
        flatrate: [{ provider_name: "Netflix", logo_path: "/nf.png" }],
        rent: [{ provider_name: "Apple TV", logo_path: "/atv.png" }],
      },
    })));
    expect(d.providers).toEqual([
      { name: "Netflix", logo: "https://image.tmdb.org/t/p/w92/nf.png", type: "flatrate" },
      { name: "Apple TV", logo: "https://image.tmdb.org/t/p/w92/atv.png", type: "rent" },
    ]);
    expect(d.providersLink).toBe("https://www.themoviedb.org/movie/438631/watch?locale=FR");
    expect(d.genres).toEqual(["Science-Fiction"]);
    expect(d.externalLinks).toContainEqual({ label: "Site officiel", url: "https://dune.movie" });
  });

  it("providers empty when FR missing", async () => {
    const d = await detailsTmdb("movie", "438631", "KEY", "FR", json(movieDetails({ US: { flatrate: [{ provider_name: "Max" }] } })));
    expect(d.providers).toEqual([]);
    expect(d.providersLink).toBeUndefined();
  });

  it("trailer prefers fr YouTube Trailer", async () => {
    const d = await detailsTmdb("movie", "438631", "KEY", "FR", json(movieDetails({})));
    expect(d.trailerUrl).toBe("https://www.youtube.com/watch?v=fr1");
  });

  it("tv totalUnits is number_of_episodes", async () => {
    const d = await detailsTmdb("tv", "2", "KEY", "FR", json({ id: 2, name: "S", first_air_date: "2020-01-01", number_of_episodes: 24, genres: [], videos: { results: [] }, "watch/providers": { results: {} } }));
    expect(d.kind).toBe("tv");
    expect(d.totalUnits).toBe(24);
  });

  it("returning series is ongoing", async () => {
    const d = await detailsTmdb("tv", "2", "KEY", "FR", json({ id: 2, name: "S", status: "Returning Series", number_of_episodes: 20, genres: [], videos: { results: [] }, "watch/providers": { results: {} } }));
    expect(d.ongoing).toBe(true);
    expect(d.totalUnits).toBe(20);
  });

  it("ended series is not ongoing", async () => {
    const d = await detailsTmdb("tv", "2", "KEY", "FR", json({ id: 2, name: "S", status: "Ended", number_of_episodes: 20, genres: [], videos: { results: [] }, "watch/providers": { results: {} } }));
    expect(d.ongoing).toBe(false);
  });

  it("tv seasons skip specials and empty seasons", async () => {
    const d = await detailsTmdb("tv", "2", "KEY", "FR", json({ id: 2, name: "S", genres: [], videos: { results: [] }, "watch/providers": { results: {} },
      seasons: [
        { season_number: 0, name: "Épisodes spéciaux", episode_count: 3 },
        { season_number: 1, name: "Saison 1", episode_count: 10 },
        { season_number: 2, name: "", episode_count: 8 },
        { season_number: 3, name: "Saison 3", episode_count: 0 },
      ] }));
    expect(d.seasons).toEqual([
      { number: 1, name: "Saison 1", episodes: 10 },
      { number: 2, name: "Saison 2", episodes: 8 },
    ]);
  });
});
