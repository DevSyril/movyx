// Injected into every frame of the app window (see lib.rs); acts only inside an
// embedded vidy or mov player. While the person watches, it spots the HLS playlist the
// player loads and tells the app (the parent page) so it can be downloaded,
// which is how downloads of embedded players work on Android, where the hidden
// capture window of capture.rs is not available.
(() => {
  if (window.top === window) return;
  if (!/(^|\.)(vidy\.st|moviez\.ac)$/i.test(location.hostname)) return;
  const page = location.href;
  const server = () => window.__movyxServer ?? null; // set by player_language.js
  // One report per server: switching server (so language) is reported again.
  let sentFor;
  const sent = () => sentFor === server();
  const seen = new Set();

  const report = (raw) => {
    if (!raw) return;
    let url;
    try {
      url = new URL(String(raw), location.href);
    } catch {
      return;
    }
    if (url.protocol !== "https:" || !/\.m3u8$/i.test(url.pathname)) return;
    if (seen.has(url.href)) return; // a former server's playlist
    seen.add(url.href);
    if (sent()) return;
    sentFor = server();
    window.parent.postMessage({ type: "movyx:stream", url: url.href, page, server: server() }, "*");
  };

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    report(url);
    return open.apply(this, arguments);
  };
  const nativeFetch = window.fetch;
  window.fetch = function (input) {
    report(typeof input === "string" || input instanceof URL ? input : input && input.url);
    return nativeFetch.apply(this, arguments);
  };
  // Requests made before the hooks, or by the video element itself.
  setInterval(() => {
    for (const entry of performance.getEntriesByType("resource")) report(entry.name);
    const video = document.querySelector("video");
    if (video && video.currentSrc) report(video.currentSrc);
  }, 1000);
  // Media events do not bubble: listen while capturing. Covers videos that are not HLS.
  document.addEventListener(
    "loadedmetadata",
    () => window.parent.postMessage({ type: "movyx:ready", page, server: server() }, "*"),
    true,
  );
})();
