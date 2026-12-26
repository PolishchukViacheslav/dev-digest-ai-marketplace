#!/usr/bin/env node
// Builds the static catalog index for the site from this repository.
//   node scripts/build-index.mjs [--root <repo>] [--out <dir>]
// Writes site/public/{index,releases,stats}.json, site/public/bodies/*.md and site/public/feed.xml.
// Exit code 1 on an invalid marketplace.json / plugin.json or a missing plugin directory (docs/SITE-SPEC.md §4.1).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { IndexBuildError, buildCatalog, writeCatalog } from './lib/catalog.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function main() {
  const { values } = parseArgs({
    options: {
      root: { type: 'string' },
      out: { type: 'string' },
    },
  });
  const root = path.resolve(values.root ?? repoRoot);
  const out = path.resolve(values.out ?? path.join(root, 'site', 'public'));
  const result = buildCatalog({ root, warn: (message) => console.warn(`build-index: warning: ${message}`) });
  writeCatalog(result, out);
  const { counts } = result.stats;
  const summary = Object.entries(counts).map(([kind, count]) => `${kind} ${count}`).join(', ');
  console.log(`build-index: ${summary}; releases ${result.stats.releases}; warnings ${result.stats.warnings}`);
  console.log(`build-index: wrote ${path.relative(process.cwd(), out) || '.'}`);
}

try {
  main();
} catch (error) {
  if (error instanceof IndexBuildError) {
    console.error(`build-index: error: ${error.message}`);
  } else {
    console.error('build-index: unexpected error');
    console.error(error);
  }
  process.exit(1);
}
