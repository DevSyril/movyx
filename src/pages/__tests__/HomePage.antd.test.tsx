import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderAt } from "../../test/render";

vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
}));
vi.mock("../../media/anilist", () => ({
  trendingAnilist: async () => [{ source: "anilist", kind: "anime", id: "1", title: "Frieren" }],
}));
vi.mock("../../media/tmdb", () => ({ trendingTmdb: vi.fn(), upcomingTmdb: vi.fn() }));
vi.mock("../../nights/repo", () => ({
  listNights: async () => [
    { id: 1, title: "Vieille soirée", startsAt: "2020-01-01T20:00:00Z", notes: "", chosenItem: null },
    { id: 2, title: "Nuit SF", startsAt: "2099-01-01T20:00:00Z", notes: "", chosenItem: null },
  ],
}));
vi.mock("../../watchlist/repo", () => ({ listWatchlist: async () => [] }));
vi.mock("../../football/repo", () => ({ listFollowed: async () => [] }));

import { HomePage } from "../HomePage";

describe("HomePage (Ant Design)", () => {
  it("renders sections with Ant Design Card", async () => {
    renderAt(<HomePage />);
    expect(await screen.findByText(/tendances films/i)).toBeInTheDocument();
    expect(await screen.findByText(/prochaine soirée/i)).toBeInTheDocument();
    // Check for Ant Design Card components
    const cards = document.querySelectorAll(".ant-card");
    expect(cards.length).toBeGreaterThan(0);
  });

  it("uses Ant Design Card for upcoming night", async () => {
    renderAt(<HomePage />);
    expect(await screen.findByText("Nuit SF")).toBeInTheDocument();
    const card = screen.getByText("Nuit SF").closest(".ant-card");
    expect(card).toBeInTheDocument();
  });

  it("uses Ant Design List for media rows", async () => {
    renderAt(<HomePage />);
    expect(await screen.findByText("Frieren")).toBeInTheDocument();
    const list = document.querySelector(".ant-list");
    expect(list).toBeInTheDocument();
  });
});
