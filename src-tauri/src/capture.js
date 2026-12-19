// Injected into the hidden capture window (see capture.rs). Lets the site's own
// player start, spots the first HLS playlist it loads, and reports it by
// navigating to a sentinel URL that Rust intercepts and blocks.
(() => {
  if (window.top !== window) return;
  const REPORT = "https://capture.movyx.invalid/?u=";
  let done = false;

  const report = (raw) => {
    if (done || !raw) return;
    let url;
    try {
      url = new URL(String(raw), location.href);
    } catch {
      return;
    }
    if (url.protocol !== "https:" || !/\.m3u8$/i.test(url.pathname)) return;
    done = true;
    location.href = REPORT + encodeURIComponent(url.href) + "&s=" + encodeURIComponent(window.__movyxServer ?? "");
  };

  // Requests made by the player (hls.js, fetch, native video).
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

  // Start playback (muted, nobody sees this window) and sweep what was loaded.
  const tick = setInterval(() => {
    if (done) return clearInterval(tick);
    for (const entry of performance.getEntriesByType("resource")) report(entry.name);
    const video = document.querySelector("video");
    if (video) {
      video.muted = true;
      if (video.currentSrc) report(video.currentSrc);
      if (video.paused) video.play().catch(() => {});
    }
    if (!video || video.paused) {
      const play = document.querySelector('button[aria-label^="play" i], button[title^="play" i]');
      if (play) play.click();
    }
  }, 500);
})();
