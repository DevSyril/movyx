import { registerPlugin, registry, getPluginsForKind } from './registry';
import type { ScraperPlugin, SearchOpts, MediaKind } from './types';
import { toast } from '../lib/toast';

const modules = import.meta.glob('./implementations/*.ts', { eager: true });

export async function loadPlugins(): Promise<Map<string, ScraperPlugin>> {
  registry.clear();

  for (const [_path, module] of Object.entries(modules)) {
    const plugin = (module as { default: ScraperPlugin }).default;
    if (plugin && typeof plugin === 'object' && 'id' in plugin) {
      registerPlugin(plugin);
    }
  }

  return registry;
}

export interface PluginSearchResult {
  pluginId: string;
  pluginName: string;
  items: MediaItem[];
  error?: string;
}

type MediaItem = {
  source: string;
  kind: MediaKind;
  id: string;
  title: string;
  year?: number;
  poster?: string;
};

export async function searchAllPlugins(
  q: string,
  opts: SearchOpts = {}
): Promise<PluginSearchResult[]> {
  const kinds: MediaKind[] = opts.kind ? [opts.kind] : ['movie', 'tv', 'anime', 'manga', 'game'];
  const searches: Promise<PluginSearchResult>[] = [];

  for (const kind of kinds) {
    const plugins = getPluginsForKind(kind);
    for (const plugin of plugins) {
      searches.push(
        (async (): Promise<PluginSearchResult> => {
          try {
            const items = await plugin.search(q, opts);
            return { pluginId: plugin.id, pluginName: plugin.name, items };
          } catch (e) {
            const message = e instanceof Error ? e.message : 'Erreur inconnue';
            toast.error(`Plugin ${plugin.name} failed: ${message}`);
            return { pluginId: plugin.id, pluginName: plugin.name, items: [], error: message };
          }
        })()
      );
    }
  }

  return Promise.all(searches);
}