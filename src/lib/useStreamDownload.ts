import { useCallback, useState } from "react";
import { message } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import type { StreamSource } from "../plugins/types";
import { captureStream, downloadMedia } from "../api/download";
import { heightOf, vidyRendition } from "./downloadQuality";
import type { MediaDetails } from "../media/types";
import { saveOfflineDetails } from "../offline/details";

export { isTauri } from "./platform";

/** Embedded players whose stream the app can capture (src-tauri/src/capture.rs). */
const CAPTURABLE = /^https:\/\/(www\.)?vidy\.st\//;
export const isCapturable = (s: StreamSource) => s.type === "iframe" && CAPTURABLE.test(s.url);

/** Direct video, or an embedded player we can capture; never a failed stream. */
export const isDownloadable = (s: StreamSource) => (s.type !== "iframe" || isCapturable(s)) && !!s.url && !s.error;

export type DownloadPhase = "capture" | "save" | null;

interface Target {
  sourceId: string;
  stream: StreamSource;
  /** Episode being saved (series), recorded with the download and in its file name. */
  episode?: { season: number; episode: number };
  /** Tallest picture wanted, for playlists offering several (best when absent). */
  maxHeight?: number;
}

interface Media {
  title: string;
  kind: string;
  mediaId: string;
  /** Title sheet, kept so the page opens offline. */
  details?: MediaDetails;
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();

/** Asks where to save, then hands the stream to the native downloader. */
export function useStreamDownload({ title, kind, mediaId, details }: Media) {
  const [phase, setPhase] = useState<DownloadPhase>(null);
  const queryClient = useQueryClient();

  const download = useCallback(
    async ({ sourceId, stream, episode, maxHeight }: Target) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      const episodeTag = episode && `S${pad(episode.season)}E${pad(episode.episode)}`;
      setPhase("save");
      try {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const captured = isCapturable(stream);
        const ext = stream.type === "hls" || captured ? "m3u8" : "mp4";
        // A playlist's rendition is picked while downloading: name the file after the limit.
        const adaptive = (stream.type === "hls" || captured) && !heightOf(stream.quality);
        const savedQuality = adaptive && maxHeight ? `${maxHeight}p` : stream.quality;
        const name = safeName([title, episodeTag, savedQuality].filter(Boolean).join(" - "));
        const dest = await save({ defaultPath: `${name}.${ext}`, filters: [{ name: "Vidéo", extensions: [ext] }] });
        if (!dest) return;

        // Embedded player: let it start in a hidden window and take the playlist it loads.
        // Done after the dialog, so the playlist's token is fresh when the download starts.
        if (captured) {
          setPhase("capture");
          const found = await captureStream(stream.url);
          const rendition = vidyRendition(found.url, maxHeight);
          stream = {
            ...stream,
            url: rendition.url,
            referrer: found.referrer,
            type: "hls",
          };
        }

        await downloadMedia({
          url: stream.url,
          dest,
          headers: stream.headers,
          referrer: stream.referrer,
          source: sourceId,
          kind,
          mediaId,
          title: episodeTag ? `${title} ${episodeTag}` : title,
          quality: savedQuality,
          format: stream.type === "hls" ? "hls" : "file",
          // A master playlist: the native side picks the tallest rendition within it.
          maxHeight: stream.type === "hls" ? maxHeight : undefined,
          season: episode?.season,
          episode: episode?.episode,
        });
        message.success("Téléchargement démarré — suivi dans « Téléchargements »");
        void queryClient.invalidateQueries({ queryKey: ["downloads"] });
        // Best effort: the download goes on even if the sheet cannot be stored.
        if (details) void saveOfflineDetails(details).catch(() => {});
      } catch (err) {
        // Tauri commands reject with a plain string.
        message.error(`Échec du téléchargement : ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setPhase(null);
      }
    },
    [title, kind, mediaId, details, queryClient],
  );

  return { download, busy: phase !== null, phase };
}
