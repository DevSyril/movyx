import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "./repo";
import { formatTime, isFinished, resumePath, resumePoint, toResume } from "./resume";

const entry = (over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  source: "tmdb", kind: "tv", id: "9", title: "Severance", episode: { season: 1, episode: 9 },
  position: 100, duration: 3000, finished: false, next: { season: 2, episode: 1 }, watchedAt: "2026-12-20T00:00:00Z", ...over,
});

describe("resume", () => {
  it("goes back into an unfinished video, else on to the next episode", () => {
    expect(resumePoint(entry())).toEqual({ episode: { season: 1, episode: 9 }, position: 100 });
    expect(resumePoint(entry({ finished: true }))).toEqual({ episode: { season: 2, episode: 1 }, position: 0 });
    expect(resumePoint(entry({ finished: true, next: null }))).toBeNull();
    expect(resumePath(entry({ kind: "movie", episode: null, next: null }))).toBe("/title/tmdb/movie/9?play=1");
  });

  it("keeps the latest of each title, and drops what is over", () => {
    const list = [
      entry({ episode: { season: 1, episode: 2 } }),
      entry({ episode: { season: 1, episode: 1 } }),
      entry({ id: "1", kind: "movie", episode: null, finished: true, next: null }),
    ];
    expect(toResume(list)).toEqual([list[0]]);
  });

  it("counts a video as seen from its credits", () => {
    expect(isFinished(2700, 3000)).toBe(false);
    expect(isFinished(2800, 3000)).toBe(true);
    expect(isFinished(10, 3000, true)).toBe(true);
  });

  it("formats times", () => {
    expect([formatTime(59.9), formatTime(605), formatTime(3725)]).toEqual(["0:59", "10:05", "1:02:05"]);
  });
});
