import { beforeEach, describe, expect, it } from "vitest";
import { capturedFor, handlePlayerMessage, resetPlayerCaptures } from "./playerCapture";

const page = "https://www.vidy.st/movie/550";
const msg = (over: Partial<{ origin: string; url: unknown; page: unknown; type: unknown }> = {}) => ({
  origin: over.origin ?? "https://www.vidy.st",
  data: { type: over.type ?? "movyx:stream", url: over.url ?? "https://cdn.example/a/index.m3u8?t=1", page: over.page ?? page },
});

describe("player captures", () => {
  beforeEach(() => resetPlayerCaptures());

  it("keeps the playlist a vidy player reports, for that page", () => {
    handlePlayerMessage(msg(), 1000);
    expect(capturedFor(`${page}/`, 2000)).toEqual({
      page, url: "https://cdn.example/a/index.m3u8?t=1", referrer: "https://www.vidy.st/", at: 1000,
    });
    expect(capturedFor("https://www.vidy.st/movie/551", 2000)).toBeNull();
  });

  it("keeps mov's playlist, for the version that played only", () => {
    const mov = "https://api.moviez.ac/serie/9/1/2";
    handlePlayerMessage(msg({ origin: "https://api.moviez.ac", page: `${mov}?lang=vf&autoplay=1` }), 1000);
    expect(capturedFor(`${mov}?lang=vf`, 2000)?.referrer).toBe("https://api.moviez.ac/");
    expect(capturedFor(`${mov}?lang=vostfr`, 2000)).toBeNull();
  });

  it("forgets it after 20 minutes, as its token expires", () => {
    handlePlayerMessage(msg(), 0);
    expect(capturedFor(page, 20 * 60 * 1000 + 1)).toBeNull();
  });

  it("ignores other sites, other messages and anything but an https playlist", () => {
    handlePlayerMessage(msg({ origin: "https://vidy.st.evil.example" }));
    handlePlayerMessage(msg({ origin: "http://www.vidy.st" }));
    handlePlayerMessage(msg({ type: "other" }));
    handlePlayerMessage(msg({ url: "https://cdn.example/a/video.mp4" }));
    handlePlayerMessage(msg({ url: "javascript:alert(1)//.m3u8" }));
    handlePlayerMessage(msg({ url: 42 }));
    expect(capturedFor(page)).toBeNull();
  });
});
