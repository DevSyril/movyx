import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../test/render";
import type { SourceResult } from "../media/search";

const searchAll = vi.fn<() => Promise<SourceResult[]>>();
vi.mock("../media/search", () => ({ searchAll: () => searchAll() }));
vi.mock("../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
}));

import { SearchPage } from "./SearchPage";

const item = (source: "tmdb" | "anilist" | "rawg", kind: "movie" | "tv" | "anime" | "manga" | "game", title: string) => ({ source, kind, id: title, title });

describe("SearchPage", () => {
  beforeEach(() => searchAll.mockReset());

  it("shows results grouped by kind", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune"), item("tmdb", "tv", "Dune: Prophecy")] },
      { source: "anilist", items: [item("anilist", "anime", "Dune anime")] },
      { source: "rawg", items: [], error: "missing-key" },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    // Group titles are in Card headers (ant-space-item), filter also has "Films" - check Card header
    const filmHeaders = screen.getAllByText(/^Films$/);
    expect(filmHeaders.length).toBeGreaterThan(0);
    const animeHeaders = screen.getAllByText(/^Animes$/);
    expect(animeHeaders.length).toBeGreaterThan(0);

    // Click the "Animes" label in the Segmented filter (has class ant-segmented-item-label)
    const segmentedAnimes = screen.getAllByText("Animes").find(el => el.closest(".ant-segmented"));
    if (segmentedAnimes) await userEvent.click(segmentedAnimes);
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
    expect(screen.getByText("Dune anime")).toBeInTheDocument();
  });

  it("shows key message", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [], error: "invalid-key" },
      { source: "anilist", items: [] },
      { source: "rawg", items: [], error: "missing-key" },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(await screen.findByText(/Clé TMDB invalide/)).toBeInTheDocument();
    expect(screen.getByText(/Ajoute ta clé RAWG/)).toBeInTheDocument();
  });

  it("shows Réessayer on network error", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [], error: "network" },
      { source: "anilist", items: [item("anilist", "manga", "Berserk")] },
      { source: "rawg", items: [] },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=berserk" });
    expect(await screen.findByRole("button", { name: "Réessayer" })).toBeInTheDocument();
    expect(screen.getByText("Berserk")).toBeInTheDocument();
  });
});
