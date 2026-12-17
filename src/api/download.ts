import { invoke } from "@tauri-apps/api/core";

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
}

export const downloadMedia = (
  url: string,
  dest: string,
  headers?: Record<string, string>
) => invoke<number>("download_media", { url, dest, headers });

export const pauseDownload = (id: number) => invoke("pause_download", { id });
export const resumeDownload = (id: number) => invoke("resume_download", { id });
export const cancelDownload = (id: number) => invoke("cancel_download", { id });
export const listDownloads = () => invoke<Download[]>("list_downloads");
export const openDownloadFolder = (id: number) => invoke("open_download_folder", { id });