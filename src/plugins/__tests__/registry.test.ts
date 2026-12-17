import { describe, expect, it, beforeEach } from 'vitest';
import { registerPlugin, getPlugin, getAllPlugins, getPluginsForKind, registry } from '../registry';
import type { ScraperPlugin } from '../types';

const mockPlugin: ScraperPlugin = {
  id: 'test',
  name: 'Test',
  baseUrl: 'https://test.com',
  supports: ['movie'],
  search: async () => [],
  details: async () => ({} as any),
  streams: async () => [],
};

const mockPlugin2: ScraperPlugin = {
  id: 'test2',
  name: 'Test 2',
  baseUrl: 'https://test2.com',
  supports: ['tv', 'anime'],
  search: async () => [],
  details: async () => ({} as any),
  streams: async () => [],
};

describe('plugin registry', () => {
  beforeEach(() => {
    registry.clear();
  });

  it('registers and retrieves plugin', () => {
    registerPlugin(mockPlugin);
    expect(getPlugin('test')).toEqual(mockPlugin);
    expect(getAllPlugins()).toContainEqual(mockPlugin);
  });

  it('returns undefined for non-existent plugin', () => {
    expect(getPlugin('nonexistent')).toBeUndefined();
  });

  it('getAllPlugins returns all registered plugins', () => {
    registerPlugin(mockPlugin);
    registerPlugin(mockPlugin2);
    const all = getAllPlugins();
    expect(all).toHaveLength(2);
    expect(all).toContainEqual(mockPlugin);
    expect(all).toContainEqual(mockPlugin2);
  });

  it('getPluginsForKind filters by supported kind', () => {
    registerPlugin(mockPlugin);
    registerPlugin(mockPlugin2);
    const moviePlugins = getPluginsForKind('movie');
    const tvPlugins = getPluginsForKind('tv');
    const animePlugins = getPluginsForKind('anime');
    const gamePlugins = getPluginsForKind('game');

    expect(moviePlugins).toHaveLength(1);
    expect(moviePlugins[0].id).toBe('test');
    expect(tvPlugins).toHaveLength(1);
    expect(tvPlugins[0].id).toBe('test2');
    expect(animePlugins).toHaveLength(1);
    expect(animePlugins[0].id).toBe('test2');
    expect(gamePlugins).toHaveLength(0);
  });

  it('overwrites plugin with same id', () => {
    registerPlugin(mockPlugin);
    const newPlugin: ScraperPlugin = {
      ...mockPlugin,
      name: 'Updated Test',
    };
    registerPlugin(newPlugin);
    expect(getPlugin('test')?.name).toBe('Updated Test');
    expect(getAllPlugins()).toHaveLength(1);
  });
});