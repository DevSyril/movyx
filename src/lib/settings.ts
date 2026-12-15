import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { load } from "@tauri-apps/plugin-store";

export interface Settings {
  tmdbKey: string;
  rawgKey: string;
  footballKey: string;
  region: string;
}

export const DEFAULT_SETTINGS: Settings = { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" };

const FILE = "settings.json";
const KEY = "settings";

async function store() {
  return load(FILE, { autoSave: false, defaults: {} });
}

export async function loadSettings(): Promise<Settings> {
  const s = await store();
  const saved = (await s.get<Partial<Settings>>(KEY)) ?? {};
  return { ...DEFAULT_SETTINGS, ...saved };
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
