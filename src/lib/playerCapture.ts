/**
 * Streams spotted inside an embedded player while it plays.
 *
 * src-tauri/src/player_capture.js runs inside the vidy iframe and posts the HLS
 * playlist the player loads. That is how an embedded player is downloaded on
 * Android (no hidden capture window there), and a shortcut on desktop.
 */
const PLAYER_HOST = /(^|\.)vidy\.st$/i;
/** Playlist links carry a short-lived token: an old capture is not reused. */
const FRESH_MS = 20 * 60 * 1000;

export interface PlayerCapture {
  /** Page of the player that loaded the playlist. */
  page: string;
  /** The playlist itself. */
  url: string;
  /** Origin to send as Referer, as the player did. */
  referrer: string;
  /** vidy server it came from, which tells its language. */
  server?: string;
  at: number;
}

let latest: PlayerCapture | null = null;
let listening = false;

/** The player has something to play. */
export interface PlayerReady {
  page: string;
  server?: string;
}
const readyListeners = new Set<(r: PlayerReady) => void>();
export function onPlayerReady(listener: (r: PlayerReady) => void) {
  readyListeners.add(listener);
  return () => void readyListeners.delete(listener);
}

/** Last playback position, posted by vidy itself as a JSON string. */
let position: { path: string; seconds: number } | null = null;

const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
};

export function handlePlayerMessage(event: Pick<MessageEvent, "origin" | "data">, now = Date.now()) {
  let origin: URL;
  try {
    origin = new URL(event.origin);
  } catch {
    return;
  }
  if (origin.protocol !== "https:" || !PLAYER_HOST.test(origin.hostname)) return;
  if (typeof event.data === "string") return readPosition(event.data);
  const data = event.data as { type?: unknown; url?: unknown; page?: unknown; server?: unknown } | null;
  if (!data || typeof data.page !== "string") return;
  const page = data.page;
  const server = typeof data.server === "string" ? data.server : undefined;
  const ready = () => readyListeners.forEach((l) => l({ page, server }));
  if (data.type === "movyx:ready") return ready();
  if (data.type !== "movyx:stream" || typeof data.url !== "string") return;
  const raw = data.url;
  const url = (() => {
    try {
      return new URL(raw);
    } catch {
      return null;
    }
  })();
  if (!url || url.protocol !== "https:" || !/\.m3u8$/i.test(url.pathname)) return;
  latest = { page, url: url.href, referrer: `${origin.origin}/`, at: now, ...(server && { server }) };
  ready();
}

function readPosition(json: string) {
  try {
    const { type, data } = JSON.parse(json);
    if (type !== "PLAYER_EVENT" || typeof data?.currentTime !== "number" || !(data.currentTime > 0)) return;
    const path = data.mediaType === "movie" ? `/movie/${data.id}` : `/${data.mediaType}/${data.id}/${data.season}/${data.episode}`;
    position = { path, seconds: Math.floor(data.currentTime) };
  } catch {
    /* not a player event */
  }
}

/** Seconds reached in the movie or episode of `pageUrl`, 0 when unknown. */
export const positionFor = (pageUrl: string) => (position && position.path === pathOf(pageUrl) ? position.seconds : 0);

/** Starts listening to the players (once). */
export function listenToPlayers() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("message", handlePlayerMessage);
}

/** The playlist captured while `pageUrl` played, if recent enough. */
export function capturedFor(pageUrl: string, now = Date.now()): PlayerCapture | null {
  if (!latest || now - latest.at > FRESH_MS) return null;
  const a = pathOf(latest.page);
  return a !== null && a === pathOf(pageUrl) ? latest : null;
}

export function resetPlayerCaptures() {
  latest = null;
}
