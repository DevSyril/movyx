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
  at: number;
}

let latest: PlayerCapture | null = null;
let listening = false;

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
  const data = event.data as { type?: unknown; url?: unknown; page?: unknown } | null;
  if (!data || data.type !== "movyx:stream" || typeof data.url !== "string" || typeof data.page !== "string") return;
  const url = (() => {
    try {
      return new URL(data.url);
    } catch {
      return null;
    }
  })();
  if (!url || url.protocol !== "https:" || !/\.m3u8$/i.test(url.pathname)) return;
  latest = { page: data.page, url: url.href, referrer: `${origin.origin}/`, at: now };
}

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
