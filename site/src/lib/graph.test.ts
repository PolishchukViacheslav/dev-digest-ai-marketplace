import { describe, expect, it } from 'vitest';
import { fixtureData } from '../test/fixtures';
import type { PluginRecord } from './types';
import { entryPointPlugin } from './graph';

function plugins(): PluginRecord[] {
  return fixtureData().index.plugins.map((plugin) => ({ ...plugin, status: 'approved' }));
}

describe('entryPointPlugin', () => {
  it('picks the plugin that has dependencies and is no dependency of another plugin, not the first one', () => {
    // Expected: research-kit depends on paved-path and nothing depends on it, although paved-path comes first.
    expect(entryPointPlugin(plugins())?.name).toBe('research-kit');
  });

  it('skips a deprecated entry point and falls back to the first plugin that is not deprecated', () => {
    const list = plugins().map((plugin) => (plugin.name === 'research-kit' ? { ...plugin, status: 'deprecated' as const } : plugin));
    // Expected: the deprecated top of the graph is not offered as the install example.
    expect(entryPointPlugin(list)?.name).toBe('paved-path');
  });

  it('falls back to the first plugin when no plugin has dependencies, and to nothing for an empty catalog', () => {
    const list = plugins().map((plugin) => ({ ...plugin, dependencies: [], dependents: [] }));
    // Expected: marketplace order decides; an empty catalog has no example.
    expect(entryPointPlugin(list)?.name).toBe('paved-path');
    expect(entryPointPlugin([])).toBeUndefined();
  });
});
