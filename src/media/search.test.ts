import { describe, expect, it } from "vitest";
import { searchAll } from "./search";
import type { HttpFetch } from "../lib/http";
import type { Settings } from "../lib/settings";

const TEST_SETTINGS: Settings = {
  tmdbKey: "",
  footballKey: "",
  region: "FR",
  plugins: {},
};

const anilistOk = { data: { Page: { media: [{ id: 1, type: "ANIME", title: { romaji: "Dune anime" }, coverImage: {}, startDate: {} }] } } };

describe("searchAll", () => {
  it("marks missing-key without calling fetch", async () => {
    const urls: string[] = [];
    const f: HttpFetch = async (url) => { urls.push(url); return new Response(JSON.stringify(anilistOk)); };
    const results = await searchAll("dune", TEST_SETTINGS, f);
    expect(results.find((r) => r.source === "tmdb")).toEqual({ source: "tmdb", items: [], error: "missing-key" });
    expect(urls.every((u) => u.startsWith("https://graphql.anilist.co"))).toBe(true);
  });

  it("one failing source does not hide others", async () => {
    const f: HttpFetch = async (url) => {
      if (url.includes("themoviedb")) throw new Error("offline");
      return new Response(JSON.stringify(anilistOk));
    };
    const results = await searchAll("dune", { ...TEST_SETTINGS, tmdbKey: "t" }, f);
    expect(results.find((r) => r.source === "tmdb")?.error).toBe("network");
    expect(results.find((r) => r.source === "anilist")?.items.map((i) => i.title)).toEqual(["Dune anime"]);
  });
});