import { useQuery } from "@tanstack/react-query";
import { isTauri } from "./platform";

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

const ENV_DEFAULTS: Settings = {
  tmdbKey: import.meta.env.VITE_TMDB_KEY ?? "",
  rawgKey: import.meta.env.VITE_RAWG_KEY ?? "",
  footballKey: import.meta.env.VITE_FOOTBALL_KEY ?? "",
  region: import.meta.env.VITE_DEFAULT_REGION ?? "FR",
  plugins: {},
};

const FILE = "settings.json";
const KEY = "settings";
const WEB_STORAGE_KEY = "movyx-settings";


async function tauriStore() {
  const { load } = await import("@tauri-apps/plugin-store");
  return load(FILE, { autoSave: false, defaults: {} });
}

async function loadSettingsTauri(): Promise<Settings> {
  const s = await tauriStore();
  const saved = (await s.get<Partial<Settings>>(KEY)) ?? {};
  // Env vars take precedence over saved settings for API keys
  return { 
    ...saved, 
    ...ENV_DEFAULTS, 
    plugins: { ...ENV_DEFAULTS.plugins, ...saved.plugins } 
  };
}

function loadSettingsWeb(): Promise<Settings> {
  try {
    const saved = localStorage.getItem(WEB_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Settings>;
      // Env vars take precedence over saved settings for API keys
      return Promise.resolve({ 
        ...parsed, 
        ...ENV_DEFAULTS, 
        plugins: { ...ENV_DEFAULTS.plugins, ...parsed.plugins } 
      });
    }
  } catch {}
  return Promise.resolve(ENV_DEFAULTS);
}

export async function loadSettings(): Promise<Settings> {
  if (isTauri()) {
    return loadSettingsTauri();
  }
  return loadSettingsWeb();
}

export function useSettings() {
  const { data } = useQuery({ queryKey: ["settings"], queryFn: loadSettings, staleTime: Infinity });
  return { settings: data };
}