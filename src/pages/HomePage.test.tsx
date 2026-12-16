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
vi.mock("../football/repo", () => ({ listFollowed: async () => [] }));

import { HomePage } from "./HomePage";

describe("HomePage", () => {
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
