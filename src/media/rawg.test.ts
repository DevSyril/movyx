import { describe, expect, it } from "vitest";
import { detailsRawg, searchRawg } from "./rawg";
import type { HttpFetch } from "../lib/http";

const json = (body: unknown): HttpFetch => async () => new Response(JSON.stringify(body), { status: 200 });

describe("rawg", () => {
  it("maps game year from released", async () => {
    const items = await searchRawg("zelda", "K", json({ results: [{ id: 22511, name: "Zelda BOTW", released: "2017-03-03", background_image: "https://img/z.jpg" }, { id: 2, name: "TBA", released: null, background_image: null }] }));
    expect(items).toEqual([
      { source: "rawg", kind: "game", id: "22511", title: "Zelda BOTW", year: 2017, poster: "https://img/z.jpg" },
      { source: "rawg", kind: "game", id: "2", title: "TBA", year: undefined, poster: undefined },
    ]);
  });

  it("details maps stores to buy providers", async () => {
    const d = await detailsRawg("22511", "K", json({
      id: 22511, name: "Zelda BOTW", released: "2017-03-03", background_image: "b", description_raw: "Link…",
      genres: [{ name: "Action" }], website: "https://zelda.com",
      stores: [{ store: { name: "Nintendo Store", domain: "nintendo.com" } }],
    }));
    expect(d.providers).toEqual([{ name: "Nintendo Store", type: "buy", url: "https://nintendo.com" }]);
    expect(d.overview).toBe("Link…");
    expect(d.externalLinks).toContainEqual({ label: "Site officiel", url: "https://zelda.com" });
  });
});
