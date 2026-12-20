import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../../test/render";
import { TitlePage } from "../TitlePage";

const { listTitleHistory, saveProgress } = vi.hoisted(() => ({ listTitleHistory: vi.fn(), saveProgress: vi.fn(async (..._a: unknown[]) => {}) }));
vi.mock("../../history/repo", () => ({ listTitleHistory, saveProgress }));
vi.mock("../../api/download", () => ({ listDownloads: async () => [], localStream: vi.fn() }));
vi.mock("../../media/tmdb", () => ({
  detailsTmdb: async () => ({
    source: "tmdb", kind: "tv", id: "9", title: "Severance", genres: [], providers: [], externalLinks: [],
    totalUnits: 19, seasons: [{ number: 1, name: "Saison 1", episodes: 9 }, { number: 2, name: "Saison 2", episodes: 10 }],
  }),
}));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => null }));
vi.mock("../../lib/settings", () => ({ useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" } }) }));
vi.mock("../../plugins/registry", () => ({
  getPluginsForKind: () => [
    { id: "vidy", name: "vidy.st", streams: async (id: string) => [{ url: `https://www.vidy.st/${id}`, quality: "Auto", type: "iframe", label: "vidy" }] },
    { id: "frenchStream", name: "french-stream.net", streams: async (id: string) => [{ url: `https://vidzy.org/${id}`, quality: "Auto", type: "iframe", label: "vidzy" }] },
  ],
}));

const past = { source: "tmdb", kind: "tv", id: "9", title: "Severance", episode: { season: 1, episode: 9 }, position: 754, duration: 3000, finished: false, next: null, player: "frenchStream:vidzy", watchedAt: "" };
const open = (query = "") => renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: `/title/tmdb/tv/9${query}` });
const player = () => screen.getByTitle(/Severance — /) as HTMLIFrameElement;
const post = (data: unknown, origin = "https://vidzy.org", source: Window | null = player().contentWindow) =>
  act(() => void window.dispatchEvent(new MessageEvent("message", { origin, source, data })));

describe("TitlePage - history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listTitleHistory.mockResolvedValue([past]);
  });

  it("resumes the last episode, in the same player, where it was left", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Reprendre S1 É9 à 12:34" }));
    await waitFor(() => expect(player().src).toBe("https://vidzy.org/tv:9:1:9"));
    const answer = vi.spyOn(player().contentWindow!, "postMessage").mockImplementation(() => {});
    post({ type: "movyx:hello" });
    expect(answer).toHaveBeenCalledWith({ type: "movyx:resume", at: 754 }, "https://vidzy.org");
  });

  it("can start again from the beginning", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: /depuis le début/i }));
    await waitFor(() => expect(player()).toBeInTheDocument());
    const answer = vi.spyOn(player().contentWindow!, "postMessage").mockImplementation(() => {});
    post({ type: "movyx:hello" });
    expect(answer).toHaveBeenCalledWith({ type: "movyx:resume", at: 0 }, "https://vidzy.org");
  });

  it("goes on with the next episode once the last one is finished", async () => {
    listTitleHistory.mockResolvedValue([{ ...past, finished: true, next: { season: 2, episode: 1 } }]);
    open();
    expect(await screen.findByRole("button", { name: "Lire S2 É1" })).toBeInTheDocument();
  });

  it("records the position, and stays on the episode when it ends", async () => {
    open("?play=1&s=1&e=9");
    await waitFor(() => expect(player().src).toContain("vidzy.org"));
    post({ type: "movyx:progress", position: 4, duration: 3000, ended: false }); // too short to count
    post({ type: "movyx:progress", position: 900, duration: 3000, ended: false }, "https://evil.example");
    post({ type: "movyx:progress", position: 900, duration: 3000, ended: false }, "https://vidzy.org", window); // not the player on screen
    expect(saveProgress).not.toHaveBeenCalled();

    post({ type: "movyx:progress", position: 2900, duration: 3000, ended: false });
    expect(saveProgress).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "9", title: "Severance" }), {
      episode: { season: 1, episode: 9 }, next: { season: 2, episode: 1 }, position: 2900, duration: 3000, finished: true, player: "frenchStream:vidzy",
    });
    expect(player().src).toBe("https://vidzy.org/tv:9:1:9");
  });

  it("starts at the beginning without history", async () => {
    listTitleHistory.mockRejectedValue(new Error("no database"));
    open();
    expect(await screen.findByRole("button", { name: "Lire S1 É1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /depuis le début/i })).not.toBeInTheDocument();
  });
});
