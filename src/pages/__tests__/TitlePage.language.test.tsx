import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../../test/render";
import { resetPlayerCaptures } from "../../lib/playerCapture";
import { TitlePage } from "../TitlePage";

const { captureStream, downloadMedia, details } = vi.hoisted(() => ({
  captureStream: vi.fn(),
  downloadMedia: vi.fn(),
  details: (source: string, kind: string) => async () => ({
    source, kind, id: "9", title: "Severance", genres: [], providers: [], externalLinks: [],
    totalUnits: 9, seasons: [{ number: 1, name: "Saison 1", episodes: 9 }],
  }),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/home/me/x.m3u8" }));
vi.mock("../../offline/details", () => ({
  saveOfflineDetails: async () => {},
  withOfflineFallback: (_r: unknown, online: () => unknown) => online(),
}));
vi.mock("../../api/download", () => ({ captureStream, downloadMedia, listDownloads: async () => [], localStream: vi.fn() }));
vi.mock("../../media/tmdb", () => ({ detailsTmdb: details("tmdb", "tv") }));
vi.mock("../../media/anilist", () => ({ detailsAnilist: details("anilist", "anime") }));
vi.mock("../../media/rawg", () => ({ detailsRawg: vi.fn() }));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => null }));
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
}));
vi.mock("../../plugins/registry", async () => {
  const { vidy } = await import("../../plugins/implementations/vidy");
  return { getPluginsForKind: () => [vidy] };
});

const base = "https://www.vidy.st/tv/9/1/2";
const tauri = window as unknown as { __TAURI__?: unknown };
const player = () => screen.getByTitle(/Severance — /) as HTMLIFrameElement;
const post = (data: unknown) =>
  act(() => void window.dispatchEvent(new MessageEvent("message", { origin: "https://www.vidy.st", data })));
const choose = async (label: string) => {
  fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Langue audio" }));
  await userEvent.click(await screen.findByTitle(label));
};
const open = (path = "tmdb/tv") =>
  renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: `/title/${path}/9?s=1&e=2` });
const play = async () => {
  await waitFor(() => expect(screen.getByRole("button", { name: /^lire/i })).toBeEnabled());
  await userEvent.click(screen.getByRole("button", { name: /^lire/i }));
};

describe("TitlePage - audio language", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    resetPlayerCaptures();
    tauri.__TAURI__ = {};
  });
  afterEach(() => {
    delete tauri.__TAURI__;
  });

  it("chosen on the cover, starts the player in that language and is kept", async () => {
    open();
    await choose("Français");
    await play();
    expect(player().src).toBe(`${base}#movyx-lang=fr`);
    expect(screen.queryByText(/chargement en/i)).not.toBeInTheDocument();
    expect(localStorage.getItem("movyx-audio-language")).toBe("fr");
  });

  it("changed while playing, reloads at the same position under a loader until the stream arrives", async () => {
    open();
    await play();
    await screen.findByTitle(/Severance — /);
    post(JSON.stringify({ type: "PLAYER_EVENT", data: { currentTime: 61, mediaType: "tv", id: "9", season: 1, episode: 2 } }));
    await choose("Français");

    const page = `${base}?autoplay=true&progress=61#movyx-lang=fr`;
    expect(player().src).toBe(page);
    expect(screen.getByText("Chargement en français…")).toBeInTheDocument();

    post({ type: "movyx:ready", page: `${base}#movyx-lang=original`, server: "miami" }); // the former player
    expect(screen.getByText("Chargement en français…")).toBeInTheDocument();

    post({ type: "movyx:stream", page, url: "https://cdn.example/fr.m3u8", server: "paris" });
    expect(screen.queryByText("Chargement en français…")).not.toBeInTheDocument();
    expect(screen.queryByText(/pas de version française/i)).not.toBeInTheDocument();
    expect(player().src).toBe(page); // no second reload
  });

  it("says so when the player fell back to the original version", async () => {
    localStorage.setItem("movyx-audio-language", "fr");
    open();
    await play();
    post({ type: "movyx:stream", page: `${base}#movyx-lang=fr`, url: "https://cdn.example/vo.m3u8", server: "miami" });
    expect(screen.getByText("Pas de version française pour ce titre : lecture en version originale.")).toBeInTheDocument();
  });

  it("downloads in the chosen language, and refuses the original version instead", async () => {
    localStorage.setItem("movyx-audio-language", "fr");
    captureStream.mockResolvedValue({ url: "https://cdn.example/vo.m3u8", referrer: "r", server: "miami" });
    open();
    const button = await screen.findByRole("button", { name: /^télécharger$/i });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(await screen.findByText(/pas de version française pour ce titre/i)).toBeInTheDocument();
    expect(captureStream).toHaveBeenCalledWith(`${base}#movyx-lang=fr`);
    expect(downloadMedia).not.toHaveBeenCalled();

    captureStream.mockResolvedValue({ url: "https://cdn.example/fr.m3u8", referrer: "r", server: "paris" });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(downloadMedia).toHaveBeenCalledWith(expect.objectContaining({ url: "https://cdn.example/fr.m3u8" })));
  });

  it("is not offered for animes, nor in the browser", async () => {
    const { unmount } = open("anilist/anime");
    await play();
    expect(player().src).toBe("https://www.vidy.st/anime/9/2#movyx-lang=original");
    expect(screen.queryByRole("combobox", { name: "Langue audio" })).not.toBeInTheDocument();
    unmount();

    delete tauri.__TAURI__;
    open();
    await play();
    expect(player().src).toBe(base);
    expect(screen.queryByRole("combobox", { name: "Langue audio" })).not.toBeInTheDocument();
  });
});
