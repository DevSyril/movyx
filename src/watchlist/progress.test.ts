import { describe, expect, it } from "vitest";
import { formatProgress, nextProgress, watchTotal } from "./progress";

describe("nextProgress", () => {
  it("nextProgress increments and switches to watching", () => {
    expect(nextProgress({ progress: 0, total: 12, status: "todo" }, 1)).toEqual({ progress: 1, status: "watching" });
  });

  it("nextProgress reaching total marks done", () => {
    expect(nextProgress({ progress: 11, total: 12, status: "watching" }, 1)).toEqual({ progress: 12, status: "done" });
  });

  it("caps at total", () => {
    expect(nextProgress({ progress: 12, total: 12, status: "done" }, 1)).toEqual({ progress: 12, status: "done" });
  });

  it("nextProgress never below zero", () => {
    expect(nextProgress({ progress: 0, total: 12, status: "todo" }, -1)).toEqual({ progress: 0, status: "todo" });
  });

  it("going back from done reopens as watching", () => {
    expect(nextProgress({ progress: 12, total: 12, status: "done" }, -1)).toEqual({ progress: 11, status: "watching" });
  });

  it("nextProgress with null total", () => {
    expect(nextProgress({ progress: 12, total: null, status: "watching" }, 1)).toEqual({ progress: 13, status: "watching" });
  });
});

describe("formatProgress", () => {
  it("formatProgress unknown total", () => {
    expect(formatProgress(12, null)).toBe("12 / ?");
  });
  it("formats known total", () => {
    expect(formatProgress(3, 24)).toBe("3 / 24");
  });
});

describe("watchTotal", () => {
  it("is null for ongoing titles so progress is never capped", () => {
    expect(watchTotal({ totalUnits: 20, ongoing: true })).toBeNull();
  });
  it("keeps the known total for finished titles", () => {
    expect(watchTotal({ totalUnits: 20, ongoing: false })).toBe(20);
  });
  it("is null when total unknown", () => {
    expect(watchTotal({ totalUnits: undefined })).toBeNull();
  });
});
