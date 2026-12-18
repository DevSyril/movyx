/**
 * Running inside the Tauri app (not a plain browser).
 *
 * Tauri 2 always defines `__TAURI_INTERNALS__` (and `isTauri`); `__TAURI__`
 * only exists with `app.withGlobalTauri`, which this app leaves off — testing
 * it alone made the desktop app behave as a browser. `__TAURI__` is still
 * accepted so tests can simulate the app.
 */
export function isTauri(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { __TAURI_INTERNALS__?: unknown; isTauri?: unknown; __TAURI__?: unknown };
  return !!(w.__TAURI_INTERNALS__ || w.isTauri || w.__TAURI__);
}

/** Android app: no save dialog for downloads, no hidden capture window. */
export function isAndroid(): boolean {
  return isTauri() && typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
}
