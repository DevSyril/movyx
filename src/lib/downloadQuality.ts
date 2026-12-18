import { useSyncExternalStore } from "react";

/** Tallest picture to download; "best" = whatever the source offers at most. */
export type DownloadQuality = "best" | "1080" | "720" | "480";

export const QUALITY_OPTIONS: { value: DownloadQuality; label: string; hint: string }[] = [
  { value: "best", label: "Meilleure", hint: "la plus haute proposée" },
  { value: "1080", label: "1080p", hint: "≈ 3 Go / heure" },
  { value: "720", label: "720p", hint: "≈ 1,3 Go / heure" },
  { value: "480", label: "480p", hint: "≈ 0,5 Go / heure" },
];

const KEY = "movyx-download-quality";
const DEFAULT: DownloadQuality = "720";
const listeners = new Set<() => void>();

function read(): DownloadQuality {
  try {
    const v = localStorage.getItem(KEY);
    if (QUALITY_OPTIONS.some((o) => o.value === v)) return v as DownloadQuality;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT;
}

export function setDownloadQuality(q: DownloadQuality) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* kept for this session only */
  }
  listeners.forEach((l) => l());
}

/** The chosen download quality, shared by every button and kept between sessions. */
export function useDownloadQuality(): [DownloadQuality, (q: DownloadQuality) => void] {
  const q = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULT,
  );
  return [q, setDownloadQuality];
}

export const maxHeightOf = (q: DownloadQuality): number | undefined => (q === "best" ? undefined : Number(q));

export const qualityLabel = (q: DownloadQuality) => QUALITY_OPTIONS.find((o) => o.value === q)!.label;

/** Picture height in a stream label such as "1080p" or "HD 720"; undefined when none. */
export function heightOf(label: string | undefined): number | undefined {
  const m = label?.match(/(\d{3,4})\s*p?\b/i);
  const h = m ? Number(m[1]) : NaN;
  return h >= 144 && h <= 4320 ? h : undefined;
}

/**
 * Among streams of the same title, the one to save for `maxHeight`: the tallest
 * that fits, else the smallest; streams with no stated height come after.
 */
export function pickByHeight<T>(items: T[], quality: (t: T) => string | undefined, maxHeight?: number): T | undefined {
  const known = items.filter((t) => heightOf(quality(t)) !== undefined);
  if (known.length === 0) return items[0];
  const h = (t: T) => heightOf(quality(t))!;
  const fit = known.filter((t) => maxHeight === undefined || h(t) <= maxHeight);
  if (fit.length) return fit.reduce((a, b) => (h(b) > h(a) ? b : a));
  return known.reduce((a, b) => (h(b) < h(a) ? b : a));
}

/** vidy serves each rendition at its own playlist: …/index-s1080p-v1-a1.m3u8. */
const VIDY_LADDER = [1080, 720, 480];
const VIDY_RENDITION = /([-/]s)(\d{3,4})(p[-.])/;

/**
 * The captured vidy playlist for a lower picture height, when asked for.
 * Only steps down within the renditions vidy is known to serve, so the URL exists.
 */
export function vidyRendition(url: string, maxHeight?: number): { url: string; height?: number } {
  const m = url.match(VIDY_RENDITION);
  if (!m) return { url };
  const current = Number(m[2]);
  if (maxHeight === undefined || current <= maxHeight) return { url, height: current };
  const target = VIDY_LADDER.find((h) => h <= maxHeight) ?? VIDY_LADDER[VIDY_LADDER.length - 1];
  return { url: url.replace(VIDY_RENDITION, `$1${target}$3`), height: target };
}
