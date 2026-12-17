import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { load } from "@tauri-apps/plugin-store";

export interface PluginConfig {
  enabled: boolean;
  credentials?: Record<string, string>;
  customHeaders?: Record<string, string>;
}

export interface Settings {
  tmdbKey: string;
  rawgKey: string;
  footballKey: string;
  region: string;
  plugins: Record<string, PluginConfig>;
}

export const DEFAULT_SETTINGS: Settings = {
  tmdbKey: "",
  rawgKey: "",
  footballKey: "",
  region: "FR",
  plugins: {},
};

const FILE = "settings.json";
const KEY = "settings";

async function store() {
  return load(FILE, { autoSave: false, defaults: {} });
}

export async function loadSettings(): Promise<Settings> {
  const s = await store();
  const saved = (await s.get<Partial<Settings>>(KEY)) ?? {};
  return { ...DEFAULT_SETTINGS, ...saved, plugins: { ...DEFAULT_SETTINGS.plugins, ...saved.plugins } };
}

export async function saveSettings(settings: Settings): Promise<void> {
  const s = await store();
  await s.set(KEY, settings);
  await s.save();
}

export function useSettings() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["settings"], queryFn: loadSettings, staleTime: Infinity });
  const save = useCallback(
    async (next: Settings) => {
      await saveSettings(next);
      qc.setQueryData(["settings"], next);
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "settings" });
    },
    [qc],
  );
  return { settings: data, save };
}