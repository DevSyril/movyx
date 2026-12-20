import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";
import type { StreamSource } from "../../plugins/types";
import { resetPlayerCaptures } from "../../lib/playerCapture";

const save = vi.fn();
const downloadMedia = vi.fn();
const listDownloads = vi.fn();
const captureStream = vi.fn();
const saveOfflineDetails = vi.fn(async (..._a: unknown[]) => {});
vi.mock("../../offline/details", () => ({
  saveOfflineDetails: (...a: unknown[]) => saveOfflineDetails(...a),
  withOfflineFallback: (_ref: unknown, online: () => unknown) => online(),
}));
let pluginStreams: StreamSource[] = [];

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: (...a: unknown[]) => save(...a) }));
vi.mock("../../api/download", () => ({
  downloadMedia: (...a: unknown[]) => downloadMedia(...a),
  listDownloads: () => listDownloads(),
  captureStream: (...a: unknown[]) => captureStream(...a),
  localStream: (d: { id: number; format: string }) => ({ url: `movyx-media://localhost/${d.id}/x`, quality: "1080p", type: d.format === "hls" ? "hls" : "mp4" }),
}));
vi.mock("../../media/tmdb", () => ({
  detailsTmdb: async () => ({
    source: "tmdb", kind: "tv", id: "9", title: "Severance", genres: [], providers: [], externalLinks: [],
    totalUnits: 19, ongoing: true,
    seasons: [{ number: 1, name: "Saison 1", episodes: 9 }, { number: 2, name: "Saison 2", episodes: 10 }],
  }),
}));
vi.mock("../../media/anilist", () => ({ detailsAnilist: vi.fn() }));
vi.mock("../../media/rawg", () => ({ detailsRawg: vi.fn() }));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => <button>Ajouter</button> }));
vi.mock("../../components/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../../components/VideoPlayer", () => ({ VideoPlayer: ({ source }: { source: { url: string } }) => <video data-testid="video" src={source.url} /> }));
vi.mock("../../components/ExternalLink", () => ({ openExternal: vi.fn() }));
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
}));
vi.mock("../../plugins/registry", () => ({
  getPluginsForKind: () => [
    { id: "vidy", name: "vidy.st", baseUrl: "", supports: ["tv"], search: vi.fn(), details: vi.fn(), streams: async () => pluginStreams },
  ],
}));

const route = "/title/tmdb/tv/9?s=2&e=5";
const coverButton = () => screen.findByRole("button", { name: /^télécharger$/i });

async function renderPage() {
  const { TitlePage } = await import("../TitlePage");
  renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route });
  await screen.findByRole("heading", { name: /severance/i });
}

describe("TitlePage - download", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    listDownloads.mockResolvedValue([]);
    resetPlayerCaptures();
    (window as unknown as { __TAURI__?: unknown }).__TAURI__ = {};
  });
  afterEach(() => {
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    vi.restoreAllMocks();
  });

  it("downloads the direct stream from the cover, with the episode in the file name", async () => {
    pluginStreams = [{ url: "https://cdn/x.m3u8", quality: "1080p", type: "hls", referrer: "https://ref" }];
    save.mockResolvedValue("/home/me/Severance.m3u8");
    downloadMedia.mockResolvedValue(1);
    await renderPage();

    await waitFor(async () => expect(await coverButton()).toBeEnabled());
    await userEvent.click(await coverButton());

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "Severance - S02E05 - 1080p.m3u8" }));
    await waitFor(() =>
      expect(downloadMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "https://cdn/x.m3u8", dest: "/home/me/Severance.m3u8", referrer: "https://ref", title: "Severance S02E05", quality: "1080p",
          format: "hls", season: 2, episode: 5,
        }),
      ),
    );
    // the title sheet is kept for offline viewing
    await waitFor(() => expect(saveOfflineDetails).toHaveBeenCalledWith(expect.objectContaining({ id: "9", title: "Severance" })));
  });

  it("saves in the folder set once for all, without asking", async () => {
    localStorage.setItem("movyx-download-folder", "/media/films");
    pluginStreams = [{ url: "https://cdn/x.mp4", quality: "720p", type: "mp4" }];
    await renderPage();
    await waitFor(async () => expect(await coverButton()).toBeEnabled());
    await userEvent.click(await coverButton());
    await waitFor(() =>
      expect(downloadMedia).toHaveBeenCalledWith(expect.objectContaining({ folder: "/media/films", dest: "Severance - S02E05 - 720p.mp4" })),
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("downloads from mov when it is the player in use", async () => {
    pluginStreams = [
      { url: "https://www.vidy.st/tv/9/2/5", quality: "Auto", type: "iframe", label: "vidy", language: "original" },
      { url: "https://api.moviez.ac/serie/9/2/5?lang=vf", quality: "Auto", type: "iframe", label: "mov", language: "fr" },
    ];
    save.mockResolvedValue("/home/me/x.m3u8");
    captureStream.mockResolvedValue({ url: "https://strm1.uqload.vc/a/master.m3u8?t=1", referrer: "https://api.moviez.ac/", server: null });
    await renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /lire s2 é5/i }));
    await userEvent.click(await screen.findByRole("combobox", { name: "Lecteur" }));
    await userEvent.click(await screen.findByTitle("mov – Français"));
    await userEvent.click(await screen.findByRole("button", { name: /télécharger \(mov/i }));
    await waitFor(() =>
      expect(downloadMedia).toHaveBeenCalledWith(expect.objectContaining({ url: "https://strm1.uqload.vc/a/master.m3u8?t=1", format: "hls" })),
    );
    expect(captureStream).toHaveBeenCalledExactlyOnceWith("https://api.moviez.ac/serie/9/2/5?lang=vf");
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: expect.stringContaining("Français") }));
  });

  it("also floats a download button on the player", async () => {
    pluginStreams = [{ url: "https://cdn/x.mp4", quality: "720p", type: "mp4" }];
    save.mockResolvedValue(null); // user cancels the dialog
    await renderPage();

    await userEvent.click(screen.getByRole("button", { name: /lire s2 é5/i }));
    const floating = await screen.findByRole("button", { name: /télécharger \(vidy\.st · 720p\)/i });
    await userEvent.click(floating);
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(downloadMedia).not.toHaveBeenCalled();
  });

  it("is disabled when only embedded players are found", async () => {
    pluginStreams = [{ url: "https://vidy/tv/9/2/5", quality: "Auto", type: "iframe" }];
    await renderPage();
    await waitFor(async () => expect(await coverButton()).toHaveAttribute("title", expect.stringMatching(/aucun flux téléchargeable/i)));
    expect(await coverButton()).toBeDisabled();
  });

  it("is disabled outside the desktop app", async () => {
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    pluginStreams = [{ url: "https://cdn/x.mp4", quality: "720p", type: "mp4" }];
    await renderPage();
    const btn = await coverButton();
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", expect.stringMatching(/disponible dans l'application/i));
  });

  it("plays this episode's completed download from disk first, and does not offer to download it again", async () => {
    pluginStreams = [{ url: "https://cdn/x.m3u8", quality: "1080p", type: "hls" }];
    listDownloads.mockResolvedValue([
      { id: 3, kind: "tv", mediaId: "9", status: "completed", season: 2, episode: 5, format: "hls" },
      { id: 4, kind: "tv", mediaId: "9", status: "completed", season: 2, episode: 6, format: "hls" }, // other episode
      { id: 5, kind: "tv", mediaId: "9", status: "downloading", season: 2, episode: 5, format: "hls" }, // not finished
    ]);
    await renderPage();

    await waitFor(async () => expect(await screen.findByRole("button", { name: /hors ligne ✓/i })).toBeDisabled());
    await userEvent.click(screen.getByRole("button", { name: /lire s2 é5/i }));
    await waitFor(() => expect(screen.getByTestId("video")).toHaveAttribute("src", "movyx-media://localhost/3/x"));
    // the sheet of a title with a local copy is kept up to date
    expect(saveOfflineDetails).toHaveBeenCalledWith(expect.objectContaining({ id: "9" }));
  });

  it("captures the stream of a vidy player, then downloads it as HLS with its referrer", async () => {
    pluginStreams = [{ url: "https://www.vidy.st/tv/9/2/5", quality: "Auto", type: "iframe" }];
    save.mockResolvedValue("/home/me/Severance.m3u8");
    captureStream.mockResolvedValue({ url: "https://cdn.example/vd/x/index-s1080p.m3u8?s=tok", referrer: "https://www.vidy.st/" });
    downloadMedia.mockResolvedValue(1);
    await renderPage();

    await waitFor(async () => expect(await coverButton()).toBeEnabled());
    await userEvent.click(await coverButton());

    // asks where to save first (as a playlist), then captures
    // at the default quality (720p), named after it
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "Severance - S02E05 - 720p.m3u8" }));
    await waitFor(() => expect(captureStream).toHaveBeenCalledWith("https://www.vidy.st/tv/9/2/5"));
    await waitFor(() =>
      expect(downloadMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "https://cdn.example/vd/x/index-s720p.m3u8?s=tok", referrer: "https://www.vidy.st/", format: "hls",
          source: "vidy", season: 2, episode: 5, quality: "720p", maxHeight: 720,
        }),
      ),
    );
  });

  it("reports a failed capture without starting a download", async () => {
    pluginStreams = [{ url: "https://www.vidy.st/tv/9/2/5", quality: "Auto", type: "iframe" }];
    save.mockResolvedValue("/home/me/Severance.m3u8");
    captureStream.mockRejectedValue("aucun flux vidéo détecté : le lecteur n'a pas démarré à temps");
    await renderPage();

    await waitFor(async () => expect(await coverButton()).toBeEnabled());
    await userEvent.click(await coverButton());
    expect(await screen.findByText(/aucun flux vidéo détecté/i)).toBeInTheDocument();
    expect(downloadMedia).not.toHaveBeenCalled();
  });

  it("saves the stream that fits the chosen quality, and remembers the choice", async () => {
    pluginStreams = [
      { url: "https://cdn/1080.mp4", quality: "1080p", type: "mp4" },
      { url: "https://cdn/720.mp4", quality: "720p", type: "mp4" },
      { url: "https://cdn/480.mp4", quality: "480p", type: "mp4" },
    ];
    save.mockResolvedValue("/home/me/S.mp4");
    downloadMedia.mockResolvedValue(1);
    await renderPage();

    // default: 720p
    await waitFor(async () => expect(await coverButton()).toBeEnabled());
    expect(await coverButton()).toHaveAttribute("title", "Télécharger (vidy.st · 720p)");

    await userEvent.click(screen.getByRole("combobox", { name: /qualité de téléchargement/i }));
    await userEvent.click(await screen.findByText("480p", { selector: ".quality-option" + " *, .quality-option" }));
    await waitFor(async () => expect(await coverButton()).toHaveAttribute("title", "Télécharger (vidy.st · 480p)"));
    await userEvent.click(await coverButton());
    await waitFor(() => expect(downloadMedia).toHaveBeenCalledWith(expect.objectContaining({ url: "https://cdn/480.mp4", quality: "480p" })));
    expect(localStorage.getItem("movyx-download-quality")).toBe("480");
  });

  describe("with the playlist seen while the player played", () => {
    const vidyPage = "https://www.vidy.st/tv/9/2/5";
    const playerPosts = (origin = "https://www.vidy.st") =>
      window.dispatchEvent(
        new MessageEvent("message", {
          origin,
          data: { type: "movyx:stream", url: "https://cdn.example/vd/x/index-s1080p.m3u8?s=tok", page: `${vidyPage}/` },
        }),
      );
    const onAndroid = () =>
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14; SM-A546B) Mobile");

    it("on Android, asks to start playback first, without saving anything", async () => {
      onAndroid();
      pluginStreams = [{ url: vidyPage, quality: "Auto", type: "iframe" }];
      await renderPage();

      await waitFor(async () => expect(await coverButton()).toBeEnabled());
      await userEvent.click(await coverButton());
      expect((await screen.findAllByText(/lance d.abord la lecture/i)).length).toBeGreaterThan(0);
      expect(save).not.toHaveBeenCalled();
      expect(captureStream).not.toHaveBeenCalled();
      expect(downloadMedia).not.toHaveBeenCalled();
    });

    it("on Android, downloads it into the app's folder, with no dialog and no hidden window", async () => {
      onAndroid();
      pluginStreams = [{ url: vidyPage, quality: "Auto", type: "iframe" }];
      downloadMedia.mockResolvedValue(1);
      await renderPage();
      playerPosts();

      await waitFor(async () => expect(await coverButton()).toBeEnabled());
      await userEvent.click(await coverButton());
      await waitFor(() =>
        expect(downloadMedia).toHaveBeenCalledWith(
          expect.objectContaining({
            url: "https://cdn.example/vd/x/index-s720p.m3u8?s=tok", referrer: "https://www.vidy.st/",
            dest: "Severance - S02E05 - 720p.m3u8", format: "hls",
          }),
        ),
      );
      expect(save).not.toHaveBeenCalled();
      expect(captureStream).not.toHaveBeenCalled();
    });

    it("on desktop, skips the hidden capture window", async () => {
      pluginStreams = [{ url: vidyPage, quality: "Auto", type: "iframe" }];
      save.mockResolvedValue("/home/me/Severance.m3u8");
      downloadMedia.mockResolvedValue(1);
      await renderPage();
      playerPosts();

      await waitFor(async () => expect(await coverButton()).toBeEnabled());
      await userEvent.click(await coverButton());
      await waitFor(() => expect(downloadMedia).toHaveBeenCalledWith(expect.objectContaining({ dest: "/home/me/Severance.m3u8" })));
      expect(captureStream).not.toHaveBeenCalled();
    });

    it("ignores the same message from another site", async () => {
      onAndroid();
      pluginStreams = [{ url: vidyPage, quality: "Auto", type: "iframe" }];
      await renderPage();
      playerPosts("https://ads.example");

      await waitFor(async () => expect(await coverButton()).toBeEnabled());
      await userEvent.click(await coverButton());
      expect((await screen.findAllByText(/lance d.abord la lecture/i)).length).toBeGreaterThan(0);
      expect(downloadMedia).not.toHaveBeenCalled();
    });
  });
});
