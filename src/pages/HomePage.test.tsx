import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../test/render";

vi.mock("../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
}));
vi.mock("../media/anilist", () => ({
  trendingAnilist: async () => [{ source: "anilist", kind: "anime", id: "1", title: "Frieren" }],
}));
vi.mock("../media/tmdb", () => ({ trendingTmdb: vi.fn(), upcomingTmdb: vi.fn() }));
vi.mock("../nights/repo", () => ({
  listNights: async () => [
    { id: 1, title: "Vieille soirée", startsAt: "2020-01-01T20:00:00Z", notes: "", chosenItem: null },
    { id: 2, title: "Nuit SF", startsAt: "2099-01-01T20:00:00Z", notes: "", chosenItem: null },
  ],
}));
vi.mock("../watchlist/repo", () => ({ listWatchlist: async () => [] }));
vi.mock("../history/repo", () => ({
  listHistory: async () => [
    { source: "tmdb", kind: "tv", id: "9", title: "Severance", episode: { season: 1, episode: 3 }, position: 600, duration: 3000, finished: false, next: null, watchedAt: "2026-12-19T20:00:00Z" },
  ],
}));
vi.mock("../football/repo", () => ({ listFollowed: async () => [] }));

import { HomePage } from "./HomePage";

describe("HomePage", () => {
  it("offers to go on with what was being watched", async () => {
    renderAt(<HomePage />);
    const card = await screen.findByRole("link", { name: /severance/i });
    expect(card).toHaveAttribute("href", "/title/tmdb/tv/9?play=1&s=1&e=3");
    expect(card).toHaveTextContent("S1 É3 · 10:00");
  });

  it("HomePage renders sections independently", async () => {
    renderAt(<HomePage />);
    await screen.findByText("Tendances films & séries");
    // Multiple sections show the key message, just verify it exists
    const keyMessages = screen.getAllByText(/Ajoute ta clé TMDB/);
    expect(keyMessages.length).toBeGreaterThan(0);
    expect(await screen.findByText("Frieren")).toBeInTheDocument();
    expect(await screen.findByText("Nuit SF")).toBeInTheDocument();
    expect(screen.queryByText("Vieille soirée")).not.toBeInTheDocument();
  });
});
