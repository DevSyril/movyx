import { describe, it, expect, afterEach } from "vitest";
import { isTauri } from "./platform";

type W = { __TAURI_INTERNALS__?: unknown; isTauri?: unknown; __TAURI__?: unknown };
const w = window as unknown as W;

describe("isTauri", () => {
  afterEach(() => {
    delete w.__TAURI_INTERNALS__;
    delete w.isTauri;
    delete w.__TAURI__;
  });

  it("is false in a plain browser", () => {
    expect(isTauri()).toBe(false);
  });

  it("detects Tauri 2 without withGlobalTauri (the app's configuration)", () => {
    w.__TAURI_INTERNALS__ = {};
    expect(isTauri()).toBe(true);
  });

  it("detects the isTauri flag and the legacy global", () => {
    w.isTauri = true;
    expect(isTauri()).toBe(true);
    delete w.isTauri;
    w.__TAURI__ = {};
    expect(isTauri()).toBe(true);
  });
});
