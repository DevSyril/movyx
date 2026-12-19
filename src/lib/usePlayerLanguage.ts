import { useEffect, useState } from "react";
import type { MediaKind } from "../media/types";
import type { StreamSource } from "../plugins/types";
import { languageLabel, languageOf, missingLanguage, playerUrl, useAudioLanguage, type AudioLanguage } from "./audioLanguage";
import { listenToPlayers, onPlayerReady, positionFor, resetPlayerCaptures } from "./playerCapture";
import { isCapturable, isTauri } from "./useStreamDownload";

/** The loader never hides the player longer than this. */
export const RELOAD_TIMEOUT_MS = 20_000;

/** Audio language of the embedded player on the stage: its address, its reloads, and whether the language was found. */
export function usePlayerLanguage({ stream, kind, playing }: { stream?: StreamSource; kind: MediaKind; playing: boolean }) {
  const [language, setLanguage] = useAudioLanguage();
  // Only the app can act inside the player, through its injected scripts.
  const scripted = isTauri() && !!stream && isCapturable(stream);
  const available = scripted && kind !== "anime";
  const page = stream?.url;

  const [resume, setResume] = useState<{ page: string; at: number } | null>(null);
  const [reloadingUrl, setReloadingUrl] = useState<string | null>(null);
  /** First server each player address settled on. */
  const [served, setServed] = useState<{ url: string; server?: string } | null>(null);

  const embedUrl =
    scripted && page ? playerUrl(page, available ? language : "original", resume?.page === page ? resume.at : undefined) : undefined;

  // Another episode, or the player closed: start afresh next time.
  useEffect(() => {
    setResume(null);
    setReloadingUrl(null);
    setServed(null);
  }, [page, playing]);

  useEffect(() => {
    if (!embedUrl || !playing) return;
    listenToPlayers();
    return onPlayerReady((ready) => {
      if (ready.page !== embedUrl) return; // the player being replaced
      setReloadingUrl(null);
      // Later servers are picked by hand in the player: nothing to say about those.
      setServed((s) => (s?.url === embedUrl ? s : { url: embedUrl, server: ready.server }));
    });
  }, [embedUrl, playing]);

  useEffect(() => {
    if (!reloadingUrl) return;
    const t = setTimeout(() => setReloadingUrl(null), RELOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [reloadingUrl]);

  const change = (next: AudioLanguage) => {
    if (next === language) return;
    resetPlayerCaptures(); // the playlist seen so far is in the former language
    if (playing && page) {
      const at = positionFor(page);
      setResume({ page, at });
      setReloadingUrl(playerUrl(page, next, at));
    }
    setLanguage(next);
  };

  const got = served?.url === embedUrl ? languageOf(served?.server) : undefined;
  const missing = available && language !== "original" && got && got !== language;
  return {
    available,
    language,
    change,
    embedUrl,
    reloading:
      reloadingUrl && reloadingUrl === embedUrl
        ? language === "original" ? "Chargement en version originale…" : `Chargement en ${languageLabel(language).toLowerCase()}…`
        : undefined,
    missing: missing ? `${missingLanguage(language).replace(/^p/, "P")} : lecture en version originale.` : undefined,
  };
}
