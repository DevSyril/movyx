import type { ScraperPlugin, MediaKind } from './types';

const registry = new Map<string, ScraperPlugin>();

export function registerPlugin(plugin: ScraperPlugin): void {
  registry.set(plugin.id, plugin);
}

export function getPlugin(id: string): ScraperPlugin | undefined {
  return registry.get(id);
}

export function getAllPlugins(): ScraperPlugin[] {
  return Array.from(registry.values());
}

export function getPluginsForKind(kind: MediaKind): ScraperPlugin[] {
  return getAllPlugins().filter((plugin) => plugin.supports.includes(kind));
}

export { registry };