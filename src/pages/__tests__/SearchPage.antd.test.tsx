import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("renders search input with Ant Design Input.Search", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune")] },
      { source: "anilist", items: [] },
      { source: "rawg", items: [] },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    const input = screen.getByPlaceholderText(/film, série, anime/i);
    expect(input).toBeInTheDocument();
    expect(input.closest(".ant-input-wrapper")).toBeInTheDocument();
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

  it("shows results grouped by kind with Ant Design Card and List", async () => {
    searchAll.mockResolvedValue([
      { source: "tmdb", items: [item("tmdb", "movie", "Dune"), item("tmdb", "tv", "Dune: Prophecy")] },
      { source: "anilist", items: [item("anilist", "anime", "Dune anime")] },
      { source: "rawg", items: [], error: "missing-key" },
    ]);
    renderAt(<SearchPage />, { path: "/search", route: "/search?q=dune" });
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    // Check for Card components
    const cards = document.querySelectorAll(".ant-card");
    expect(cards.length).toBeGreaterThanOrEqual(3);
    // Check for List components
    const lists = document.querySelectorAll(".ant-list");
    expect(lists.length).toBeGreaterThanOrEqual(3);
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
