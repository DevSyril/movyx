import { describe, it, expect, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { heightOf, pickByHeight, useDownloadQuality, vidyRendition } from "./downloadQuality";

const VIDY = "https://moon.example/vd/abc/index-s1080p-v1-a1.m3u8?s=tok";

describe("download quality", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to 720p and remembers the choice", () => {
    const { result } = renderHook(() => useDownloadQuality());
    expect(result.current[0]).toBe("720");
    act(() => result.current[1]("480"));
    expect(result.current[0]).toBe("480");
    expect(renderHook(() => useDownloadQuality()).result.current[0]).toBe("480");
  });

  it("reads heights from stream labels", () => {
    expect(heightOf("1080p")).toBe(1080);
    expect(heightOf("HD 720")).toBe(720);
    expect(heightOf("Auto")).toBeUndefined();
    expect(heightOf(undefined)).toBeUndefined();
  });

  it("picks the tallest stream that fits, else the smallest", () => {
    const q = (s: string) => s;
    expect(pickByHeight(["480p", "1080p", "720p"], q, 720)).toBe("720p");
    expect(pickByHeight(["480p", "1080p", "720p"], q, undefined)).toBe("1080p");
    expect(pickByHeight(["1080p", "720p"], q, 480)).toBe("720p");
    expect(pickByHeight(["Auto", "VF"], q, 480)).toBe("Auto");
  });

  it("steps the vidy playlist down to the asked rendition", () => {
    expect(vidyRendition(VIDY, 720)).toEqual({ url: VIDY.replace("s1080p", "s720p"), height: 720 });
    expect(vidyRendition(VIDY, 480).url).toContain("index-s480p-v1-a1.m3u8?s=tok");
    expect(vidyRendition(VIDY, 600).url).toContain("s480p");
    // never upwards, and untouched when it already fits or is not a vidy rendition
    expect(vidyRendition(VIDY, undefined)).toEqual({ url: VIDY, height: 1080 });
    expect(vidyRendition(VIDY, 1080).url).toBe(VIDY);
    expect(vidyRendition("https://cdn.example/master.m3u8", 480)).toEqual({ url: "https://cdn.example/master.m3u8" });
  });
});
