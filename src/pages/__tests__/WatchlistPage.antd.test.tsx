import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

const at = "2026-12-01T10:00:00Z";
let mockData = [
  { source: "tmdb", kind: "movie", id: "1", title: "Dune", year: 2021, poster: "", progress: 0, total: 1, rating: null, status: "todo" as const, updatedAt: at },
  { source: "tmdb", kind: "tv", id: "2", title: "Severance", year: 2022, poster: "", progress: 1, total: 10, rating: 8, status: "watching" as const, updatedAt: at },
];

vi.mock("../../watchlist/repo", () => ({
  listWatchlist: async (tab: string) => mockData.filter((e) => e.status === tab),
  removeEntry: vi.fn(async (entry: { id: string }) => {
    mockData = mockData.filter((e) => e.id !== entry.id);
  }),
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

  it("renders each entry as a card with its type and year", async function() {
    renderAt(<WatchlistPage />);
    // Default tab is "todo", so only Dune should show
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByText("Severance")).not.toBeInTheDocument();
    // Switch to "watching" tab
    await userEvent.click(screen.getByRole("tab", { name: /en cours/i }));
    const card = (await screen.findByText("Severance")).closest(".watch-item");
    expect(card).toHaveTextContent("Série / émission · 2022");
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

  it("removes an entry and refreshes the list", async function() {
    renderAt(<WatchlistPage />);
    await userEvent.click(screen.getByRole("tab", { name: /en cours/i }));
    await screen.findByText("Severance");
    await userEvent.click(screen.getByRole("button", { name: "Retirer Severance" }));
    await waitFor(() => expect(screen.queryByText("Severance")).not.toBeInTheDocument());
  });
});
