// Injected before player_capture.js / capture.js; acts only on vidy pages.
// vidy has no language parameter: each dubbed language is a server, and the
// player starts on the favourite one. The app passes the language in the URL
// fragment (src/lib/audioLanguage.ts). Also tracks which server is in use, as
// the player silently falls back to another one when a title is missing.
(() => {
  if (!/(^|\.)vidy\.st$/i.test(location.hostname)) return;
  const KEY = "vidy-favorite-provider";
  const SERVER = { fr: "PARIS", es: "CANCUN", de: "MUNICH", hi: "DELHI" };
  const DUBBED = [...Object.values(SERVER), "BERLIN"];

  const language = new URLSearchParams(location.hash.slice(1)).get("movyx-lang");
  try {
    if (SERVER[language]) localStorage.setItem(KEY, SERVER[language]);
    // Original version: only undo a dubbed favourite, keep any other.
    else if (language === "original" && DUBBED.includes(localStorage.getItem(KEY))) localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the player keeps its default server */
  }

  const track = (raw) => {
    try {
      const m = new URL(String(raw), location.href).pathname.match(/\/([a-z]+)\/sources$/i);
      if (m) window.__movyxServer = m[1].toLowerCase();
    } catch {
      /* not a URL */
    }
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    track(url);
    return open.apply(this, arguments);
  };
  const nativeFetch = window.fetch;
  window.fetch = function (input) {
    track(typeof input === "string" || input instanceof URL ? input : input && input.url);
    return nativeFetch.apply(this, arguments);
  };
})();
