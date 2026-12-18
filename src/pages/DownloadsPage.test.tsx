import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../test/render";

vi.mock("../api/download", () => ({
  listDownloads: vi.fn(),
  pauseDownload: vi.fn(),
  resumeDownload: vi.fn(),
  cancelDownload: vi.fn(),
  deleteDownload: vi.fn(),
  openDownloadFolder: vi.fn(),
  localStream: (d: { id: number }) => ({ url: `movyx-media://localhost/${d.id}/f.mp4`, quality: "1080p", type: "mp4" }),
}));
const deleteOfflineDetails = vi.fn(async (..._a: unknown[]) => {});
vi.mock("../offline/details", () => ({
  deleteOfflineDetails: (...a: unknown[]) => deleteOfflineDetails(...a),
  listOfflineDetails: async () =>
    new Map([["anime:anime-123", { source: "anilist", kind: "anime", id: "anime-123", title: "Test Anime", poster: "data:image/jpeg;base64,AA" }]]),
}));
vi.mock("../components/VideoModal", () => ({
  VideoModal: ({ source, title }: { source: { url: string }; title: string }) => <div role="dialog" aria-label={title} data-src={source.url} />,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn().mockResolvedValue(vi.fn()),
}));

import { DownloadsPage } from "./DownloadsPage";
import { listDownloads, pauseDownload, resumeDownload, cancelDownload, deleteDownload, openDownloadFolder } from "../api/download";

const mockDownloads = [
  {
    id: 1,
    source: "movy.sx",
    kind: "movie",
    mediaId: "tt1234567",
    title: "Test Movie",
    localPath: "/downloads/test-movie.mp4",
    totalBytes: 1000000000,
    downloadedBytes: 500000000,
    status: "downloading" as const,
    error: null,
    quality: "1080p",
    format: "file" as const,
    season: null,
    episode: null,
    speed_bytes_per_sec: 5000000,
  },
  {
    id: 2,
    source: "anime-sama.tv",
    kind: "anime",
    mediaId: "anime-123",
    title: "Test Anime",
    localPath: "/downloads/test-anime.mp4",
    totalBytes: 500000000,
    downloadedBytes: 500000000,
    status: "completed" as const,
    error: null,
    quality: "720p",
    format: "file" as const,
    season: null,
    episode: null,
    speed_bytes_per_sec: 0,
  },
  {
    id: 3,
    source: "french-stream.net",
    kind: "series",
    mediaId: "series-456",
    title: "Failed Download",
    localPath: "/downloads/failed.mp4",
    totalBytes: 200000000,
    downloadedBytes: 50000000,
    status: "failed" as const,
    error: "Network error: Connection timeout",
    quality: "480p",
    format: "file" as const,
    season: null,
    episode: null,
    speed_bytes_per_sec: 0,
  },
  {
    id: 4,
    source: "movy.sx",
    kind: "movie",
    mediaId: "tt7654321",
    title: "Paused Movie",
    localPath: "/downloads/paused.mp4",
    totalBytes: 800000000,
    downloadedBytes: 200000000,
    status: "paused" as const,
    error: null,
    quality: "1080p",
    format: "file" as const,
    season: null,
    episode: null,
    speed_bytes_per_sec: 0,
  },
];

describe("DownloadsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listDownloads).mockResolvedValue([]);
  });

  it("renders heading", async () => {
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    expect(screen.getByRole("heading", { name: /téléchargements/i })).toBeInTheDocument();
  });

  it("shows loading state initially", async () => {
    vi.mocked(listDownloads).mockImplementation(() => new Promise(() => {}));
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    expect(screen.getByTestId("loading-spinner")).toBeInTheDocument();
  });

  it("shows empty state when no downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue([]);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByText(/aucun téléchargement/i)).toBeInTheDocument();
    });
  });

  it("renders download table with columns", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByText(/titre/i)).toBeInTheDocument();
      expect(screen.getByText(/qualité/i)).toBeInTheDocument();
      expect(screen.getByText(/progression/i)).toBeInTheDocument();
      expect(screen.getByText(/statut/i)).toBeInTheDocument();
      expect(screen.getByText(/actions/i)).toBeInTheDocument();
    });
  });

  it("renders progress bars for each download", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      const progressBars = screen.getAllByRole("progressbar");
      expect(progressBars.length).toBe(mockDownloads.length);
    });
  });

  it("shows correct status tags", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getAllByText(/téléchargement/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/terminé/i)).toBeInTheDocument();
      expect(screen.getByText(/échec/i)).toBeInTheDocument();
      expect(screen.getByText(/en pause/i)).toBeInTheDocument();
    });
  });

  it("shows pause button for active downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^pause$/i })).toBeInTheDocument();
    });
  });

  it("shows resume button for paused downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /reprendre/i })).toBeInTheDocument();
    });
  });

  it("shows cancel button for non-finished downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      const cancelButtons = screen.getAllByRole("button", { name: /annuler/i });
      expect(cancelButtons.length).toBe(2);
    });
  });

  it("shows open folder button for completed downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /ouvrir dossier/i })).toBeInTheDocument();
    });
  });

  it("links a download to its title page kept for offline viewing", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const link = await screen.findByRole("link", { name: "Test Anime" });
    expect(link).toHaveAttribute("href", "/title/anilist/anime/anime-123");
  });

  it("plays a completed download from disk in the in-app player", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const play = await screen.findByRole("button", { name: /^lire$/i });
    await userEvent.click(play);
    expect(screen.getByRole("dialog", { name: /test anime/i })).toHaveAttribute("data-src", "movyx-media://localhost/2/f.mp4");
  });

  it("shows error message for failed downloads", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByText(/network error/i)).toBeInTheDocument();
    });
  });

  it("calls pauseDownload when pause button clicked", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    vi.mocked(pauseDownload).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const pauseButton = await screen.findByRole("button", { name: /^pause$/i });
    await user.click(pauseButton);
    await waitFor(() => expect(pauseDownload).toHaveBeenCalledWith(1));
  });

  it("calls resumeDownload when resume button clicked", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    vi.mocked(resumeDownload).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const resumeButton = await screen.findByRole("button", { name: /reprendre/i });
    await user.click(resumeButton);
    await waitFor(() => expect(resumeDownload).toHaveBeenCalledWith(4));
  });

  it("calls cancelDownload when cancel button clicked", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    vi.mocked(cancelDownload).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const cancelButtons = await screen.findAllByRole("button", { name: /annuler/i });
    await user.click(cancelButtons[0]);
    await waitFor(() => expect(cancelDownload).toHaveBeenCalledWith(1));
  });

  it("calls openDownloadFolder when open folder button clicked", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    vi.mocked(openDownloadFolder).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    const openButton = await screen.findByRole("button", { name: /ouvrir dossier/i });
    await user.click(openButton);
    await waitFor(() => expect(openDownloadFolder).toHaveBeenCalledWith(2));
  });

  it("shows download speed in progress column", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByText(/mb\/s/i)).toBeInTheDocument();
    });
  });

  it("displays downloaded/total bytes", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    await waitFor(() => {
      expect(screen.getByText(/476.84 mb \/ 953.67 mb/i)).toBeInTheDocument();
    });
  });

  it("deletes a download after confirmation, with its sheet when it was the last copy", async () => {
    vi.mocked(listDownloads).mockResolvedValue(mockDownloads);
    vi.mocked(deleteDownload).mockResolvedValue(["anime", "anime-123"]);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });

    await userEvent.click(await screen.findByRole("button", { name: /supprimer test anime/i }));
    expect(await screen.findByText(/la vidéo sera effacée du disque/i)).toBeInTheDocument();
    expect(deleteDownload).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /^supprimer$/i }));

    await waitFor(() => expect(deleteDownload).toHaveBeenCalledWith(2));
    await waitFor(() => expect(deleteOfflineDetails).toHaveBeenCalledWith("anime", "anime-123"));
  });

  it("keeps the sheet while another download of the same media remains", async () => {
    const twin = { ...mockDownloads[1], id: 9, title: "Test Anime S01E02" };
    vi.mocked(listDownloads).mockResolvedValue([...mockDownloads, twin]);
    vi.mocked(deleteDownload).mockResolvedValue(["anime", "anime-123"]);
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });

    await userEvent.click(await screen.findByRole("button", { name: /supprimer test anime s01e02/i }));
    await userEvent.click(await screen.findByRole("button", { name: /^supprimer$/i }));
    await waitFor(() => expect(deleteDownload).toHaveBeenCalledWith(9));
    expect(deleteOfflineDetails).not.toHaveBeenCalled();
  });
});
