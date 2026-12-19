import { beforeEach, describe, expect, it, vi } from "vitest";
import languageScript from "../../src-tauri/src/player_language.js?raw";
import captureScript from "../../src-tauri/src/player_capture.js?raw";


/** Runs the injected scripts in a fake vidy frame. */
function frame(href: string, stored: Record<string, string> = {}) {
  const store = new Map(Object.entries(stored));
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const postMessage = vi.fn();
  const window: Record<string, unknown> = { top: {}, parent: { postMessage }, fetch: vi.fn() };
  class XHR {
    open() {}
  }
  const document = { querySelector: () => null, addEventListener: vi.fn() };
  const performance = { getEntriesByType: () => [] };
  for (const script of [languageScript, captureScript])
    new Function("window", "location", "localStorage", "XMLHttpRequest", "document", "performance", "setInterval", script)(
      window, new URL(href), localStorage, XHR, document, performance, () => 0,
    );
  return {
    favourite: () => store.get("vidy-favorite-provider"),
    fetch: (url: string) => (window.fetch as (u: string) => void)(url),
    reports: () => postMessage.mock.calls.map(([m]) => m),
  };
}

const page = "https://www.vidy.st/movie/550";
const KEY = "vidy-favorite-provider";

describe("scripts injected in the player", () => {
  beforeEach(() => vi.clearAllMocks());

  it("starts the player on the server of the chosen language", () => {
    expect(frame(`${page}#movyx-lang=fr`).favourite()).toBe("PARIS");
    expect(frame(`${page}#movyx-lang=de`, { [KEY]: "PARIS" }).favourite()).toBe("MUNICH");
  });

  it("goes back to the original version, keeping other favourites", () => {
    expect(frame(`${page}#movyx-lang=original`, { [KEY]: "PARIS" }).favourite()).toBeUndefined();
    expect(frame(`${page}#movyx-lang=original`, { [KEY]: "BOISE" }).favourite()).toBe("BOISE");
    expect(frame(page, { [KEY]: "PARIS" }).favourite()).toBe("PARIS");
  });

  it("does nothing outside vidy", () => {
    const f = frame("https://vidy.st.evil.example/#movyx-lang=fr");
    f.fetch("https://cdn.example/a.m3u8");
    expect(f.favourite()).toBeUndefined();
    expect(f.reports()).toEqual([]);
  });

  it("reports one playlist per server, with the server it came from", () => {
    const f = frame(`${page}#movyx-lang=fr`);
    f.fetch("https://api.example/paris/sources?tmdbId=550");
    f.fetch("https://cdn.example/fr.m3u8");
    f.fetch("https://cdn.example/fr-720.m3u8");
    f.fetch("https://api.example/miami/sources");
    f.fetch("https://cdn.example/fr.m3u8"); // the former server's
    f.fetch("https://cdn.example/vo.m3u8");
    expect(f.reports().map((r) => [r.url, r.server])).toEqual([
      ["https://cdn.example/fr.m3u8", "paris"],
      ["https://cdn.example/vo.m3u8", "miami"],
    ]);
    expect(f.reports()[0].page).toBe(`${page}#movyx-lang=fr`);
  });
});
