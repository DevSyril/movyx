// Injected into every frame of the app window (see lib.rs); acts only inside an
// embedded vidy player. While the person watches, it spots the HLS playlist the
// player loads and tells the app (the parent page) so it can be downloaded,
// which is how downloads of embedded players work on Android, where the hidden
// capture window of capture.rs is not available.
(() => {
  if (window.top === window) return;
  if (!/(^|\.)vidy\.st$/i.test(location.hostname)) return;
  let sent = false;

  const report = (raw) => {
    if (sent || !raw) return;
    let url;
    try {
      url = new URL(String(raw), location.href);
    } catch {
      return;
    }
    if (url.protocol !== "https:" || !/\.m3u8$/i.test(url.pathname)) return;
    sent = true;
    window.parent.postMessage({ type: "movyx:stream", url: url.href, page: location.href }, "*");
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
  const tick = setInterval(() => {
    if (sent) return clearInterval(tick);
    for (const entry of performance.getEntriesByType("resource")) report(entry.name);
    const video = document.querySelector("video");
    if (video && video.currentSrc) report(video.currentSrc);
  }, 1000);
})();
