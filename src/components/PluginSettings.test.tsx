import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PluginSettings } from "./PluginSettings";
import { renderAt } from "../test/render";
import type { Settings, PluginConfig } from "../lib/settings";

const mockSettings = {
  tmdbKey: "",
  rawgKey: "",
  footballKey: "",
  region: "FR",
  plugins: {
    movySx: { enabled: true, credentials: { cookie: "test-cookie" }, customHeaders: {} },
    animeSama: { enabled: false, credentials: {}, customHeaders: {} },
    frenchStream: { enabled: true, credentials: { token: "test-token" }, customHeaders: { "X-Custom": "value" } },
  },
};

const createMockPlugin = (id: string, name: string, baseUrl: string, supports: string[]) => ({
  id,
  name,
  baseUrl,
  supports,
  search: vi.fn(),
  details: vi.fn(),
  streams: vi.fn(),
});

const mockPlugins = [
  createMockPlugin("movySx", "movy.sx", "https://movy.sx", ["movie", "tv"]),
  createMockPlugin("animeSama", "anime-sama.tv", "https://anime-sama.tv", ["anime"]),
  createMockPlugin("frenchStream", "french-stream.net", "https://french-stream.net", ["movie", "tv"]),
];

vi.mock("../lib/settings", () => {
  return {
    useSettings: () => ({
      settings: mockSettings,
      save: vi.fn(),
    }),
    DEFAULT_SETTINGS: {
      tmdbKey: "",
      rawgKey: "",
      footballKey: "",
      region: "FR",
      plugins: {},
    },
    Settings: {} as Settings,
    PluginConfig: {} as PluginConfig,
  };
});

vi.mock("../plugins/registry", () => {
  return {
    getAllPlugins: () => mockPlugins,
    registerPlugin: vi.fn(),
    getPlugin: vi.fn(),
    getPluginsForKind: vi.fn(),
  };
});

vi.mock("../plugins/credentials", () => {
  return {
    loadPluginCredentials: vi.fn().mockResolvedValue({}),
    savePluginCredentials: vi.fn().mockResolvedValue(undefined),
    deletePluginCredentials: vi.fn().mockResolvedValue(undefined),
  };
});

describe("PluginSettings", () => {
  it("shows toggle per plugin and credential inputs", async () => {
    renderAt(<PluginSettings />);
    const user = userEvent.setup();
    
    // Find and click the movy.sx panel header to expand it
    const panelHeader = screen.getByRole("button", { name: /collapsed movy\.sx/i });
    await user.click(panelHeader);
    
    // Wait for animation to complete
    await waitFor(() => {
      expect(screen.getByRole("switch", { name: /activer movy\.sx/i })).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/session cookie for movy\.sx/i)).toBeInTheDocument();
    });
  });
});