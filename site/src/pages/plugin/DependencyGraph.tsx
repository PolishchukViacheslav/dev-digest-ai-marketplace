import { useMemo } from 'react';
import { en } from '../../i18n/en';
import { dependencyTree, dependentTree, type DependencyNode } from '../../lib/graph';
import { pluginHref } from '../../lib/routes';
import type { PluginRecord } from '../../lib/types';
import { useCatalog } from '../../state/CatalogContext';

/** Transitive dependencies → this plugin → transitive dependents. */
export function DependencyGraph({ plugin }: { plugin: PluginRecord }) {
  const { plugins } = useCatalog();
  const dependencies = useMemo(() => dependencyTree(plugin, plugins), [plugin, plugins]);
  const dependents = useMemo(() => dependentTree(plugin, plugins), [plugin, plugins]);

  return (
    <div className="dep-graph" role="group" aria-label={en.plugin.graphLabel}>
      <div className="dep-graph__column">
        <h3 className="overline">{en.plugin.dependsOn}</h3>
        {dependencies.length ? <Tree nodes={dependencies} showRange /> : <p className="muted small">{en.plugin.noDependencies}</p>}
      </div>
      <div className="dep-graph__arrow" aria-hidden="true">
        {en.common.arrow}
      </div>
      <div className="dep-graph__center">
        <span className="dep-node dep-node--self">
          <span className="dep-node__name">{plugin.name}</span>
          <span className="faint small">{en.plugin.thisPlugin}</span>
        </span>
      </div>
      <div className="dep-graph__arrow" aria-hidden="true">
        {en.common.arrow}
      </div>
      <div className="dep-graph__column">
        <h3 className="overline">{en.plugin.usedBy}</h3>
        {dependents.length ? <Tree nodes={dependents} showRange={false} /> : <p className="muted small">{en.plugin.noDependents}</p>}
      </div>
    </div>
  );
}

function Tree({ nodes, showRange }: { nodes: DependencyNode[]; showRange: boolean }) {
  return (
    <ul className="dep-tree">
      {nodes.map((node) => (
        <li key={node.name}>
          <span className="dep-node" data-problem={node.satisfied === false || !node.inMarketplace || undefined}>
            {node.inMarketplace ? (
              <a className="dep-node__name" href={pluginHref(node.name)}>
                {node.name}
              </a>
            ) : (
              <span className="dep-node__name">{node.name}</span>
            )}
            {showRange && <span className="mono faint small">{en.plugin.depRange(node.range)}</span>}
            {node.resolvedVersion && <span className="mono small">{en.plugin.depResolved(node.resolvedVersion)}</span>}
            {!node.inMarketplace && <span className="warn small">{en.plugin.depExternal}</span>}
            {node.satisfied === false && <span className="warn small">{en.plugin.depUnsatisfied}</span>}
            {node.cycle && <span className="warn small">{en.plugin.depCycle}</span>}
          </span>
          {node.children.length > 0 && <Tree nodes={node.children} showRange={showRange} />}
        </li>
      ))}
    </ul>
  );
}
