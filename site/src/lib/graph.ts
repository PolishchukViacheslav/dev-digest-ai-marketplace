// Dependency trees for the plugin page: transitive dependencies and transitive dependents.
import type { Dependency, PluginRecord } from './types';

export interface DependencyNode {
  name: string;
  range: string | null;
  resolvedVersion: string | null;
  inMarketplace: boolean;
  satisfied: boolean | null;
  cycle: boolean;
  children: DependencyNode[];
}

export function dependencyTree(plugin: PluginRecord, byName: Map<string, PluginRecord>): DependencyNode[] {
  const walk = (deps: Dependency[], path: Set<string>): DependencyNode[] =>
    deps.map((dep) => {
      const cycle = path.has(dep.name);
      const target = dep.inMarketplace ? byName.get(dep.name) : undefined;
      return {
        name: dep.name,
        range: dep.range,
        resolvedVersion: dep.resolvedVersion,
        inMarketplace: dep.inMarketplace,
        satisfied: dep.satisfied,
        cycle,
        children: target && !cycle ? walk(target.dependencies, new Set([...path, dep.name])) : [],
      };
    });
  return walk(plugin.dependencies, new Set([plugin.name]));
}

export function dependentTree(plugin: PluginRecord, byName: Map<string, PluginRecord>): DependencyNode[] {
  const walk = (current: PluginRecord, path: Set<string>): DependencyNode[] =>
    current.dependents.map((dependent) => {
      const cycle = path.has(dependent.name);
      const target = byName.get(dependent.name);
      return {
        name: dependent.name,
        range: dependent.range,
        resolvedVersion: target?.version ?? null,
        inMarketplace: Boolean(target),
        satisfied: null,
        cycle,
        children: target && !cycle ? walk(target, new Set([...path, dependent.name])) : [],
      };
    });
  return walk(plugin, new Set([plugin.name]));
}

/**
 * The plugin the Getting started page uses as its install example: the entry point of the graph — a plugin that
 * brings dependencies and that no other plugin depends on — skipping deprecated plugins. Falls back to the first
 * plugin that is not deprecated, then to the first plugin.
 */
export function entryPointPlugin(plugins: readonly PluginRecord[]): PluginRecord | undefined {
  const active = plugins.filter((plugin) => plugin.status !== 'deprecated');
  return active.find((plugin) => plugin.dependencies.length > 0 && plugin.dependents.length === 0) ?? active[0] ?? plugins[0];
}
