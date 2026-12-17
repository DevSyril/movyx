import { describe, expect, it, vi } from "vitest";

const data = new Map<string, unknown>();
vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => ({
    get: async (k: string) => data.get(k),
    set: async (k: string, v: unknown) => void data.set(k, v),
    save: async () => {},
  }),
}));

import { loadSettings, saveSettings, DEFAULT_SETTINGS } from "./settings";

describe("settings", () => {
  it("loadSettings returns defaults when store empty", async () => {
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("saveSettings persists values read back by loadSettings", async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, tmdbKey: "k1", footballKey: "f", region: "BE" });
    await expect(loadSettings()).resolves.toEqual({ ...DEFAULT_SETTINGS, tmdbKey: "k1", footballKey: "f", region: "BE" });
  });
});