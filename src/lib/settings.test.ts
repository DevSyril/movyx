import { describe, expect, it, vi } from "vitest";

const data = new Map<string, unknown>();
vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => ({
    get: async (k: string) => data.get(k),
    set: async (k: string, v: unknown) => void data.set(k, v),
    save: async () => {},
  }),
}));

import { loadSettings, type Settings } from "./settings";

const TEST_DEFAULTS: Settings = {
  tmdbKey: "test-tmdb-key",
  rawgKey: "",
  footballKey: "",
  region: "FR",
  plugins: {},
};

describe("settings", () => {
  it("loadSettings returns defaults when store empty", async () => {
    await expect(loadSettings()).resolves.toEqual(TEST_DEFAULTS);
  });

  it("persists values read back by loadSettings", async () => {
    const custom: Settings = { ...TEST_DEFAULTS, tmdbKey: "k1", footballKey: "f", region: "BE" };
    await loadSettings();
    data.set("settings", custom);
    await expect(loadSettings()).resolves.toEqual(custom);
  });

  it("plugins field round-trips correctly", async () => {
    const plugins: Settings["plugins"] = {
      movySx: { enabled: true, credentials: { cookie: "test" }, customHeaders: { "X-Custom": "value" } },
      animeSama: { enabled: false, credentials: {}, customHeaders: {} },
    };
    const settingsWithPlugins: Settings = { ...TEST_DEFAULTS, plugins };
    data.set("settings", settingsWithPlugins);
    await expect(loadSettings()).resolves.toEqual(settingsWithPlugins);
  });
});