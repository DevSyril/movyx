import { describe, expect, it } from 'vitest';
import { loadPlugins } from '../loader';

describe('plugin loader', () => {
  it('loads plugins from src/plugins/implementations/*.ts', async () => {
    const plugins = await loadPlugins();
    expect(plugins.size).toBeGreaterThan(0);
    expect(plugins.has('movySx')).toBe(true);
  });

  it('returns a Map of plugins', async () => {
    const plugins = await loadPlugins();
    expect(plugins instanceof Map).toBe(true);
  });

  it('each loaded plugin has required properties', async () => {
    const plugins = await loadPlugins();
    for (const [id, plugin] of plugins) {
      expect(plugin.id).toBe(id);
      expect(typeof plugin.name).toBe('string');
      expect(typeof plugin.baseUrl).toBe('string');
      expect(Array.isArray(plugin.supports)).toBe(true);
      expect(typeof plugin.search).toBe('function');
      expect(typeof plugin.details).toBe('function');
      expect(typeof plugin.streams).toBe('function');
    }
  });
});