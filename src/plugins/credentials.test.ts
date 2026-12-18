import { describe, expect, it, vi, beforeEach } from "vitest";

const credentialStore = new Map<string, unknown>();

vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => ({
    get: async (k: string) => credentialStore.get(k),
    set: async (k: string, v: unknown) => void credentialStore.set(k, v),
    save: async () => {},
  }),
}));

const localStorageMock: Record<string, string> = {};
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: vi.fn((key: string) => localStorageMock[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { localStorageMock[key] = value; }),
    removeItem: vi.fn((key: string) => { delete localStorageMock[key]; }),
  },
  writable: true,
  configurable: true,
});

import { savePluginCredentials, loadPluginCredentials, deletePluginCredentials } from "./credentials";

describe("credentials", () => {
  beforeEach(() => {
    credentialStore.clear();
    Object.keys(localStorageMock).forEach((k) => delete localStorageMock[k]);
  });

  it("savePluginCredentials and loadPluginCredentials round-trip", async () => {
    const credentials = { cookie: "session-abc", token: "xyz" };
    await savePluginCredentials("testPlugin", credentials);
    const loaded = await loadPluginCredentials("testPlugin");
    expect(loaded).toEqual(credentials);
  });

  it("loadPluginCredentials returns empty object for unknown plugin", async () => {
    const loaded = await loadPluginCredentials("nonexistent");
    expect(loaded).toEqual({});
  });

  it("deletePluginCredentials removes stored credentials", async () => {
    await savePluginCredentials("toDelete", { key: "value" });
    await deletePluginCredentials("toDelete");
    const loaded = await loadPluginCredentials("toDelete");
    expect(loaded).toEqual({});
  });

  it("overwrites existing credentials for same plugin", async () => {
    await savePluginCredentials("plugin", { v1: "old" });
    await savePluginCredentials("plugin", { v2: "new" });
    const loaded = await loadPluginCredentials("plugin");
    expect(loaded).toEqual({ v2: "new" });
  });

  it("multiple plugins store credentials independently", async () => {
    await savePluginCredentials("pluginA", { key: "valueA" });
    await savePluginCredentials("pluginB", { key: "valueB" });
    const loadedA = await loadPluginCredentials("pluginA");
    const loadedB = await loadPluginCredentials("pluginB");
    expect(loadedA).toEqual({ key: "valueA" });
    expect(loadedB).toEqual({ key: "valueB" });
  });
});
