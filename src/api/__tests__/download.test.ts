import { describe, it, expect, vi, beforeEach } from "vitest";
import { downloadMedia, listDownloads, pauseDownload, resumeDownload, cancelDownload, openDownloadFolder } from "../download";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

import { invoke } from "@tauri-apps/api/core";

describe("download API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("downloadMedia returns DownloadId", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(42);
    const id = await downloadMedia({
      url: "https://example.com/video.mp4",
      dest: "test.mp4",
      headers: {},
    });
    expect(typeof id).toBe("number");
    expect(id).toBe(42);
    expect(invoke).toHaveBeenCalledWith("download_media", {
      url: "https://example.com/video.mp4",
      dest: "test.mp4",
      headers: {},
    });
  });

  it("listDownloads returns array of downloads", async () => {
    const mockDownloads = [
      {
        id: 1,
        source: "movySx",
        kind: "anime",
        mediaId: "123",
        title: "Test Anime",
        localPath: "/downloads/test.mp4",
        totalBytes: 1000,
        downloadedBytes: 500,
        status: "downloading" as const,
        error: null,
        quality: "1080p",
      },
    ];
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(mockDownloads);
    const result = await listDownloads();
    expect(Array.isArray(result)).toBe(true);
    expect(result).toEqual(mockDownloads);
  });

  it("pauseDownload calls invoke with correct args", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    await pauseDownload(1);
    expect(invoke).toHaveBeenCalledWith("pause_download", { id: 1 });
  });

  it("resumeDownload calls invoke with correct args", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    await resumeDownload(1);
    expect(invoke).toHaveBeenCalledWith("resume_download", { id: 1 });
  });

  it("cancelDownload calls invoke with correct args", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    await cancelDownload(1);
    expect(invoke).toHaveBeenCalledWith("cancel_download", { id: 1 });
  });

  it("openDownloadFolder calls invoke with correct args", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    await openDownloadFolder(1);
    expect(invoke).toHaveBeenCalledWith("open_download_folder", { id: 1 });
  });
});