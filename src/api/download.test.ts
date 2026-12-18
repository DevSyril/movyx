import { describe, it, expect, vi } from "vitest";
import { localStream, type Download } from "./download";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  // same shape as Tauri on Linux/macOS
  convertFileSrc: (path: string, protocol: string) => `${protocol}://localhost/${encodeURIComponent(path)}`,
}));

const base: Download = {
  id: 7, source: "movySx", kind: "movie", mediaId: "1", title: "Dune", localPath: "/home/me/Vidéos/Dune - 1080p.m3u8",
  totalBytes: 1, downloadedBytes: 1, status: "completed", error: null, quality: "1080p", format: "hls", season: null, episode: null,
};

describe("localStream", () => {
  it("points the player at the download through the media protocol", () => {
    expect(localStream(base)).toEqual({ url: "movyx-media://localhost/7/Dune%20-%201080p.m3u8", quality: "1080p", type: "hls" });
  });

  it("handles Windows paths and direct files", () => {
    const s = localStream({ ...base, localPath: "C:\\Users\\me\\Film.mp4", format: "file", quality: "" });
    expect(s).toEqual({ url: "movyx-media://localhost/7/Film.mp4", quality: "Local", type: "mp4" });
  });
});
