import { describe, expect, it, vi } from "vitest";

const data = new Map<string, unknown>();
vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => ({
    get: async (k: string) => data.get(k),
    set: async (k: string, v: unknown) => void data.set(k, v),
    save: async () => {},
  }),
}));

import { loadSettings, saveSettings } from "./settings";

describe("settings", () => {
  it("loadSettings returns defaults when store empty", async () => {
    await expect(loadSettings()).resolves.toEqual({ tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" });
  });

  it("saveSettings persists values read back by loadSettings", async () => {
    await saveSettings({ tmdbKey: "k1", rawgKey: "", footballKey: "f", region: "BE" });
    await expect(loadSettings()).resolves.toEqual({ tmdbKey: "k1", rawgKey: "", footballKey: "f", region: "BE" });
  });
});
