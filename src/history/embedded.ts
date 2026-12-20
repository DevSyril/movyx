/** Playback position of a video, in seconds. */
export interface PlaybackProgress {
  position: number;
  duration: number;
  ended: boolean;
}

/** How a player starts and what it tells. */
export interface PlaybackTracking {
  /** Seconds to start at; undefined while not known yet. */
  resumeAt: () => number | undefined;
  onProgress: (p: PlaybackProgress) => void;
}

/** Players running src-tauri/src/player_progress.js: keep in step. */
const PLAYER_HOST = /(^|\.)(vidy\.st|vidzy\.org|moviez\.ac|uqload\.vc|doply\.net|playmogo\.com)$/i;

const isPlayer = (origin: string) => {
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && PLAYER_HOST.test(u.hostname);
  } catch {
    return false;
  }
};

/** Talks with the script injected in an embedded player. Returns how to stop. */
export function trackEmbeddedPlayer(frame: () => Window | null | undefined, { resumeAt, onProgress }: PlaybackTracking) {
  const onMessage = (event: MessageEvent) => {
    // Only the player on screen: one being replaced must not speak for the next.
    if (!event.source || event.source !== frame() || !isPlayer(event.origin)) return;
    const data = event.data as { type?: unknown; position?: unknown; duration?: unknown; ended?: unknown } | null;
    if (data?.type === "movyx:hello") {
      const at = resumeAt();
      if (at !== undefined) (event.source as Window).postMessage({ type: "movyx:resume", at }, event.origin);
    } else if (data?.type === "movyx:progress") {
      const { position, duration } = data;
      if (typeof position !== "number" || typeof duration !== "number" || !(position >= 0) || !(duration > 0) || !Number.isFinite(duration)) return;
      onProgress({ position: Math.min(position, duration), duration, ended: data.ended === true });
    }
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}
