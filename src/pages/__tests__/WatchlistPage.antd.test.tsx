import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

const mockData = [
  { source: "tmdb", kind: "movie", id: "1", title: "Dune", year: 2021, poster: "", progress: 0, total: 1, rating: null, status: "todo" as const },
  { source: "tmdb", kind: "tv", id: "2", title: "Severance", year: 2022, poster: "", progress: 1, total: 10, rating: 8, status: "watching" as const },
];

vi.mock("../../watchlist/repo", () => ({
  listWatchlist: async (tab: string) => mockData.filter((e) => e.status === tab),
  removeEntry: vi.fn(),
  setProgress: vi.fn(),
  setRating: vi.fn(),
}));
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));

import { WatchlistPage } from "../WatchlistPage";

describe("WatchlistPage (Ant Design)", () => {
  it("renders status tabs with Ant Design Tabs", async function() {
    renderAt(<WatchlistPage />);
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /à voir/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /en cours/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /vu/i })).toBeInTheDocument();
  });

  it("renders kind filter with Ant Design Select", async function() {
    renderAt(<WatchlistPage />);
    const select = document.querySelector(".ant-select");
    expect(select).toBeInTheDocument();
  });

  it("renders watchlist items with Ant Design Table", async function() {
    renderAt(<WatchlistPage />);
    // Default tab is "todo", so only Dune should show
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    // Switch to "watching" tab
    await userEvent.click(screen.getByRole("tab", { name: /en cours/i }));
    expect(await screen.findByText("Severance")).toBeInTheDocument();
    // Check for Table instead of Cards
    const table = document.querySelector(".ant-table");
    expect(table).toBeInTheDocument();
  });

  it("renders progress controls with Ant Design Button and Rate", async function() {
    renderAt(<WatchlistPage />);
    // On "watching" tab, Severance has progress
    await userEvent.click(screen.getByRole("tab", { name: /en cours/i }));
    await screen.findByText("Severance");
    expect(screen.getByRole("button", { name: /reculer/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /avancer/i })).toBeInTheDocument();
    expect(screen.getByText("1 / 10")).toBeInTheDocument();
    // Rating now uses Rate component (star icons)
    const rateStars = document.querySelectorAll('[data-testid="icon"]');
    expect(rateStars.length).toBeGreaterThan(0);
  });

  it("renders delete button with Ant Design Button danger", async function() {
    renderAt(<WatchlistPage />);
    await userEvent.click(screen.getByRole("tab", { name: /en cours/i }));
    await screen.findByText("Severance");
    const deleteBtn = screen.getByRole("button", { name: /retirer/i });
    expect(deleteBtn).toBeInTheDocument();
    expect(deleteBtn).toHaveClass("ant-btn-dangerous");
  });
});
