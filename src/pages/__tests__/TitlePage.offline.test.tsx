import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../../test/render";

const select = vi.fn();
vi.mock("../../lib/db", () => ({ getDb: async () => ({ select: (...a: unknown[]) => select(...a), execute: vi.fn() }) }));
vi.mock("../../media/tmdb", () => ({ detailsTmdb: async () => Promise.reject(new TypeError("Failed to fetch")) }));
vi.mock("../../media/anilist", () => ({ detailsAnilist: vi.fn() }));
vi.mock("../../media/rawg", () => ({ detailsRawg: vi.fn() }));
vi.mock("../../api/download", () => ({ listDownloads: async () => [], localStream: vi.fn(), downloadMedia: vi.fn() }));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => <button>Ajouter</button> }));
vi.mock("../../components/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
}));
vi.mock("../../plugins/registry", () => ({ getPluginsForKind: () => [] }));

describe("TitlePage - offline", () => {
  beforeEach(() => {
    (window as unknown as { __TAURI__?: unknown }).__TAURI__ = {};
  });
  afterEach(() => {
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
  });

  it("opens a downloaded title from its stored sheet when the network is down", async () => {
    const sheet = {
      source: "tmdb", kind: "movie", id: "1", title: "Dune", overview: "A mythic journey.", genres: ["SF"],
      providers: [], externalLinks: [], poster: "data:image/jpeg;base64,AAAA",
    };
    select.mockResolvedValue([{ source: "tmdb", kind: "movie", id: "1", data: JSON.stringify(sheet) }]);
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });

    expect(await screen.findByRole("heading", { name: /dune/i })).toBeInTheDocument();
    expect(screen.getByText("Hors ligne")).toBeInTheDocument();
    expect(screen.getByText(/a mythic journey/i)).toBeInTheDocument();
    expect(select).toHaveBeenCalledWith(expect.stringContaining("offline_details"), ["tmdb", "movie", "1"]);
  });

  it("still shows the network error for a title that was never downloaded", async () => {
    select.mockResolvedValue([]);
    vi.resetModules();
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("button", { name: /réessayer/i }, { timeout: 4000 })).toBeInTheDocument();
  });
});
