import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { hideSplash } from "./splash";

describe("hideSplash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockReturnValue(200);
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 16));
    document.body.innerHTML = '<div id="splash"></div><div id="root"></div>';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("waits for the minimum time, fades out, then removes the splash", () => {
    hideSplash(1000);
    vi.advanceTimersByTime(32 + 700);
    expect(document.getElementById("splash")?.classList.contains("is-done")).toBe(false);

    vi.advanceTimersByTime(100); // 800ms left from 200ms → done at ~832ms
    const splash = document.getElementById("splash")!;
    expect(splash.classList.contains("is-done")).toBe(true);

    splash.dispatchEvent(new Event("transitionend"));
    expect(document.getElementById("splash")).toBeNull();
  });

  it("removes it even when no transition fires", () => {
    hideSplash(0);
    vi.advanceTimersByTime(32 + 650);
    expect(document.getElementById("splash")).toBeNull();
  });

  it("does nothing without a splash", () => {
    document.body.innerHTML = "";
    expect(() => hideSplash()).not.toThrow();
  });
});
