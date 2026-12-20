import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { StreamSource } from "../plugins/types";

export interface Download {
  id: number;
  source: string;
  kind: string;
  mediaId: string;
  title: string;
  localPath: string;
  totalBytes: number | null;
  downloadedBytes: number;
  status: "pending" | "downloading" | "paused" | "completed" | "failed" | "cancelled";
  error: string | null;
  quality: string;
  /** "hls": `localPath` is a playlist with its segments in `<name>.parts/`. */
  format: "file" | "hls";
  season: number | null;
  episode: number | null;
  speed_bytes_per_sec?: number;
}

export interface DownloadMediaOptions {
  url: string;
  dest: string;
  /** Folder to save in, under the name in `dest`; never overwrites a file there. */
  folder?: string;
  headers?: Record<string, string>;
  referrer?: string;
  source?: string;
  kind?: string;
  mediaId?: string;
  title?: string;
  quality?: string;
  format?: "file" | "hls";
  season?: number;
  episode?: number;
  /** HLS: tallest picture to keep (best when absent). */
  maxHeight?: number;
  [key: string]: unknown;
}

/** Plays an embedded player in a hidden window and returns the HLS playlist it loads. */
export const captureStream = (pageUrl: string) => invoke<{ url: string; referrer: string; server?: string | null }>("capture_stream", { pageUrl });

export const downloadMedia = (options: DownloadMediaOptions) =>
  invoke<number>("download_media", options);

/** Stops it if running and deletes its files; resolves to its media as [kind, mediaId], if it existed. */
export const deleteDownload = (id: number) => invoke<[string, string] | null>("delete_download", { id });

export const pauseDownload = (id: number) => invoke("pause_download", { id });
export const resumeDownload = (id: number) => invoke("resume_download", { id });
export const cancelDownload = (id: number) => invoke("cancel_download", { id });
export const listDownloads = () => invoke<Download[]>("list_downloads");
export const openDownloadFolder = (id: number) => invoke("open_download_folder", { id });
/** Custom protocol registered by the app (src-tauri/src/download/media_protocol.rs). */
const MEDIA_SCHEME = "movyx-media";

/** A completed download as a stream the in-app player reads from disk. */
export function localStream(d: Download): StreamSource {
  const fileName = d.localPath.split(/[\\/]/).pop() ?? "";
  // convertFileSrc gives the platform's form: movyx-media://localhost/ or http://movyx-media.localhost/
  const base = convertFileSrc("", MEDIA_SCHEME);
  return {
    url: `${base}${d.id}/${encodeURIComponent(fileName)}`,
    quality: d.quality || "Local",
    type: d.format === "hls" ? "hls" : "mp4",
  };
}
