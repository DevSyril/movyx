import type { ScraperPlugin, MediaKind } from './types';
import { isTauri } from "../lib/platform";

const registry = new Map<string, ScraperPlugin>();


export function registerPlugin(plugin: ScraperPlugin): void {
  registry.set(plugin.id, plugin);
}

export function getPlugin(id: string): ScraperPlugin | undefined {
  return registry.get(id);
}

export function getAllPlugins(): ScraperPlugin[] {
  const all = Array.from(registry.values());
  if (!isTauri()) {
    return all.filter((p) => !p.tauriOnly);
  }
  return all;
}

export function getPluginsForKind(kind: MediaKind): ScraperPlugin[] {
  return getAllPlugins().filter((plugin) => plugin.supports.includes(kind));
}

export { registry };