import { describe, expect, it } from "vitest";
import { languageOf, playerUrl } from "./audioLanguage";
import { handlePlayerMessage, positionFor } from "./playerCapture";

describe("audio language", () => {
  it("reads the language of a server", () => {
    expect(languageOf("paris")).toBe("fr");
    expect(languageOf("berlin")).toBe("de");
    expect(languageOf("miami")).toBe("original");
    expect(languageOf(null)).toBeUndefined();
  });

  it("builds the player address, resuming only on a reload", () => {
    const url = "https://www.vidy.st/tv/1399/1/2";
    expect(playerUrl(url, "fr")).toBe(`${url}#movyx-lang=fr`);
    expect(playerUrl(url, "fr", 0)).toBe(`${url}?autoplay=true#movyx-lang=fr`);
    expect(playerUrl(url, "fr", 95)).toBe(`${url}?autoplay=true&progress=95#movyx-lang=fr`);
  });

  it("follows the playback position of the episode", () => {
    const data = { event: "timeupdate", currentTime: 95.7, id: "1399", mediaType: "tv", season: 1, episode: 2 };
    handlePlayerMessage({ origin: "https://www.vidy.st", data: JSON.stringify({ type: "PLAYER_EVENT", data }) });
    handlePlayerMessage({ origin: "https://www.vidy.st", data: "not json" });
    expect(positionFor("https://www.vidy.st/tv/1399/1/2")).toBe(95);
    expect(positionFor("https://www.vidy.st/tv/1399/1/3")).toBe(0);
  });
});
