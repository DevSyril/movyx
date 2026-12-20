import { useCallback, useState } from "react";
import { message } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import type { StreamLanguage, StreamSource } from "../plugins/types";
import { captureStream, downloadMedia } from "../api/download";
import { heightOf, vidyRendition } from "./downloadQuality";
import type { MediaDetails } from "../media/types";
import { saveOfflineDetails } from "../offline/details";
import { isAndroid } from "./platform";
import { getDownloadFolder } from "./downloadFolder";
import { capturedFor, listenToPlayers } from "./playerCapture";

export { isTauri } from "./platform";

/** Embedded players whose stream the app can capture (src-tauri/src/capture.rs). */
const CAPTURABLE = /^https:\/\/((www\.)?vidy\.st|api\.moviez\.ac)\//;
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

/** Version named in the file of an embedded player that states its language. */
const VERSION_TAG: Partial<Record<StreamLanguage, string>> = { fr: "Français", "fr-CA": "VFQ", vostfr: "VOSTFR" };

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();

/** Shown when an embedded player has not been started yet on Android. */
export const PLAY_FIRST = "lance d'abord la lecture de la vidéo, puis appuie à nouveau sur Télécharger";

/** Asks where to save (desktop, unless a folder is set), then hands the stream to the native downloader. */
export function useStreamDownload({ title, kind, mediaId, details }: Media) {
  const [phase, setPhase] = useState<DownloadPhase>(null);
  const queryClient = useQueryClient();
  listenToPlayers();

  const download = useCallback(
    async ({ sourceId, stream, episode, maxHeight }: Target) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      const episodeTag = episode && `S${pad(episode.season)}E${pad(episode.episode)}`;
      setPhase("save");
      try {
        const captured = isCapturable(stream);
        const version = stream.language && VERSION_TAG[stream.language];
        const ext = stream.type === "hls" || captured ? "m3u8" : "mp4";
        // A playlist's rendition is picked while downloading: name the file after the limit.
        const adaptive = (stream.type === "hls" || captured) && !heightOf(stream.quality);
        const savedQuality = adaptive && maxHeight ? `${maxHeight}p` : stream.quality;
        const name = safeName([title, episodeTag, captured && version, savedQuality].filter(Boolean).join(" - "));
        // The playlist the embedded player loaded while the person watched.
        const seen = captured ? capturedFor(stream.url) : null;
        if (captured && !seen && isAndroid()) throw new Error(PLAY_FIRST);

        // Android: no dialog, the file goes into the app's own downloads folder (Rust side).
        let dest: string | null = `${name}.${ext}`;
        const folder = isAndroid() ? null : getDownloadFolder();
        if (!isAndroid() && !folder) {
          const { save } = await import("@tauri-apps/plugin-dialog");
          dest = await save({ defaultPath: dest, filters: [{ name: "Vidéo", extensions: [ext] }] });
          if (!dest) return;
        }

        // Embedded player: use what it loaded, or (desktop) let it start in a hidden window
        // and take the playlist it loads. Done after the dialog, so the token is fresh.
        if (captured) {
          setPhase("capture");
          const found = seen ?? (await captureStream(stream.url));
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
          folder: folder ?? undefined,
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
