import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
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
  it("renders each section as a labelled region", async () => {
    renderAt(<HomePage />);
    expect(await screen.findByRole("region", { name: /tendances films/i })).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: /prochaine soirée/i })).toBeInTheDocument();
  });

  it("links the upcoming night to its page", async () => {
    renderAt(<HomePage />);
    const link = (await screen.findByText("Nuit SF")).closest("a");
    expect(link).toHaveAttribute("href", "/nights/2");
  });

  it("renders media rows as poster links", async () => {
    renderAt(<HomePage />);
    const link = (await screen.findByText("Frieren")).closest("a");
    expect(link).toHaveAttribute("href", "/title/anilist/anime/1");
    expect(link?.closest(".rail__track")).toBeInTheDocument();
  });
});
