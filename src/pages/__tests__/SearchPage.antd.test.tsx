import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../../test/render";
import type { SourceResult } from "../../media/search";

const searchAll = vi.fn<() => Promise<SourceResult[]>>();
vi.mock("../../media/search", () => ({ searchAll: () => searchAll() }));
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
}));

import { SearchPage } from "../SearchPage";

const item = (source: "tmdb" | "anilist" | "rawg", kind: "movie" | "tv" | "anime" | "manga" | "game", title: string) => ({ source, kind, id: title, title });

describe("SearchPage (Ant Design)", () => {
  beforeEach(() => searchAll.mockReset());

  it("renders the search field", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune")] },
      { source: "anilist", items: [] },
      { source: "rawg", items: [] },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    const input = screen.getByPlaceholderText(/film, série, anime/i);
    expect(input).toBeInTheDocument();
    expect(input).toHaveAccessibleName(/rechercher/i);
  });

  it("renders filter with Ant Design Segmented", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune")] },
      { source: "anilist", items: [] },
      { source: "rawg", items: [] },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(screen.getByRole("radiogroup", { name: /filtrer par type/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /tout/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /films/i })).toBeInTheDocument();
  });

  it("shows results grouped by kind", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune"), item("tmdb", "tv", "Dune: Prophecy")] },
      { source: "anilist", items: [item("anilist", "anime", "Dune anime")] },
      { source: "rawg", items: [], error: "missing-key" },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /^films \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /^séries & émissions \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /^animes \(1\)/i })).toBeInTheDocument();
  });

  it("shows key message with Ant Design Alert/Message", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [], error: "invalid-key" },
      { source: "anilist", items: [] },
      { source: "rawg", items: [], error: "missing-key" },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(await screen.findByText(/clé tmdb invalide/i)).toBeInTheDocument();
    expect(screen.getByText(/ajoute ta clé rawg/i)).toBeInTheDocument();
  });

  it("shows Retry button with Ant Design Button", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [], error: "network" },
      { source: "anilist", items: [item("anilist", "manga", "Berserk")] },
      { source: "rawg", items: [] },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=berserk" });
    expect(await screen.findByRole("button", { name: /réessayer/i })).toBeInTheDocument();
    expect(screen.getByText("Berserk")).toBeInTheDocument();
  });
});
