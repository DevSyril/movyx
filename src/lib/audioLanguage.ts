import { useSyncExternalStore } from "react";

/** Audio languages vidy has a server for ("original" = its default servers). */
export type AudioLanguage = "original" | "fr" | "es" | "de" | "hi";

export const LANGUAGE_OPTIONS: { value: AudioLanguage; label: string; adjective: string }[] = [
  { value: "original", label: "Version originale", adjective: "originale" },
  { value: "fr", label: "Français", adjective: "française" },
  { value: "es", label: "Espagnol", adjective: "espagnole" },
  { value: "de", label: "Allemand", adjective: "allemande" },
  { value: "hi", label: "Hindi", adjective: "hindi" },
];

/** vidy's dubbed servers; src-tauri/src/player_language.js picks them. */
const SERVER_LANGUAGE: Record<string, AudioLanguage> = { paris: "fr", cancun: "es", munich: "de", berlin: "de", delhi: "hi" };

/** Language of a vidy server; undefined when the server is not known. */
export const languageOf = (server?: string | null): AudioLanguage | undefined =>
  server ? (SERVER_LANGUAGE[server.toLowerCase()] ?? "original") : undefined;

const option = (l: AudioLanguage) => LANGUAGE_OPTIONS.find((o) => o.value === l)!;
export const languageLabel = (l: AudioLanguage) => option(l).label;
export const missingLanguage = (l: AudioLanguage) => `pas de version ${option(l).adjective} pour ce titre`;

/**
 * Address of a vidy player for a language. The fragment never reaches the
 * server: the script injected in the player reads it. `resumeAt` is given when
 * reloading a playing video, which then starts by itself.
 */
export function playerUrl(url: string, language: AudioLanguage, resumeAt?: number) {
  const u = new URL(url);
  if (resumeAt !== undefined) {
    u.searchParams.set("autoplay", "true");
    if (resumeAt > 0) u.searchParams.set("progress", String(resumeAt));
  }
  u.hash = `movyx-lang=${language}`;
  return u.href;
}

const KEY = "movyx-audio-language";
const listeners = new Set<() => void>();
const read = (): AudioLanguage => {
  try {
    const v = localStorage.getItem(KEY);
    if (LANGUAGE_OPTIONS.some((o) => o.value === v)) return v as AudioLanguage;
  } catch {
    /* storage unavailable */
  }
  return "original";
};

function setAudioLanguage(l: AudioLanguage) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* storage unavailable: stays on the original version */
  }
  listeners.forEach((notify) => notify());
}

/** The preferred audio language, kept between titles and sessions. */
export function useAudioLanguage(): [AudioLanguage, (l: AudioLanguage) => void] {
  const language = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "original" as const,
  );
  return [language, setAudioLanguage];
}
