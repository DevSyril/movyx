import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";
import { HistoryPage } from "./HistoryPage";

const { listHistory, removeFromHistory, clearHistory } = vi.hoisted(() => ({ listHistory: vi.fn(), removeFromHistory: vi.fn(async () => {}), clearHistory: vi.fn(async () => {}) }));
vi.mock("../history/repo", () => ({ listHistory, removeFromHistory, clearHistory }));

const film = { source: "tmdb", kind: "movie", id: "1", title: "Dune", episode: null, position: 3725, duration: 9000, finished: false, next: null, watchedAt: "2026-12-19T20:00:00Z" };
const episode = { ...film, kind: "tv", id: "9", title: "Severance", episode: { season: 1, episode: 3 }, finished: true };

describe("HistoryPage", () => {
  it("lists what was watched, with where to resume, and forgets on demand", async () => {
    listHistory.mockResolvedValue([film, episode]);
    renderAt(<HistoryPage />);
    expect(await screen.findByText("1:02:05 / 2:30:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /reprendre/i })).toHaveAttribute("href", "/title/tmdb/movie/1?play=1");
    expect(screen.getByRole("link", { name: "Severance · S1 É3" })).toHaveAttribute("href", "/title/tmdb/tv/9?s=1&e=3");
    expect(screen.getByText("Vu")).toBeInTheDocument();

    listHistory.mockResolvedValue([episode]);
    await userEvent.click(screen.getByRole("button", { name: "Retirer Dune de l'historique" }));
    expect(removeFromHistory).toHaveBeenCalledWith(film);
    await waitFor(() => expect(screen.queryByText("Dune")).not.toBeInTheDocument());
  });

  it("says so when empty", async () => {
    listHistory.mockResolvedValue([]);
    renderAt(<HistoryPage />);
    expect(await screen.findByText("Ce que tu regardes apparaîtra ici")).toBeInTheDocument();
  });
});
