import { registerPlugin, registry } from './registry';
import type { ScraperPlugin } from './types';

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