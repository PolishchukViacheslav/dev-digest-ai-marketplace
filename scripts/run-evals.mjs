#!/usr/bin/env node
// Run a plugin's `claude plugin eval` suite with its REAL dependencies loaded.
//
// `claude plugin eval <path>` (checked on Claude Code 2.1.332) loads only the plugin under test, and a plugin whose
// dependencies are missing is disabled (`dependency-unsatisfied`), so its cases would silently test nothing. A case's
// `plugins:` list may only name directories inside the plugin. This script therefore evaluates a scratch copy that
// nests the plugin's transitive dependencies (copied from this repository, same commit) under `.eval-deps/` and points
// every case at them. The shipped case files are not changed.
//
// Usage: node scripts/run-evals.mjs <plugin> [--report] [any claude plugin eval option, e.g. --runs 3 --tag smoke]
//   --report   write plugins/<plugin>/evals/REPORT.md from the result (scripts/eval-report.mjs)
//   Default options: --no-publish --trust-plugin. The JSON result goes to plugins/<plugin>/evals/results/<ts>.json.
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [plugin, ...rest] = process.argv.slice(2);
if (!plugin || plugin.startsWith('--')) {
  console.error('usage: node scripts/run-evals.mjs <plugin> [--report] [claude plugin eval options]');
  process.exit(2);
}
const writeReport = rest.includes('--report');
const passthrough = rest.filter((a) => a !== '--report');

const manifestOf = (name) => JSON.parse(readFileSync(join(root, 'plugins', name, '.claude-plugin', 'plugin.json'), 'utf8'));

/** Transitive dependencies inside this marketplace, dependencies before dependents. */
export function transitiveDeps(name, seen = new Set()) {
  for (const d of manifestOf(name).dependencies ?? []) {
    const dep = typeof d === 'string' ? d.split('@')[0] : d.name;
    if (!seen.has(dep)) {
      seen.add(dep);
      transitiveDeps(dep, seen);
    }
  }
  return [...seen];
}

function caseDirs(evalsDir) {
  const out = [];
  for (const name of readdirSync(evalsDir)) {
    const p = join(evalsDir, name);
    if (!statSync(p).isDirectory() || name === 'results' || name === 'mocks') continue;
    if (existsSync(join(p, 'prompt.md'))) out.push(p);
    else out.push(...caseDirs(p));
  }
  return out;
}

const deps = transitiveDeps(plugin);
const scratchRoot = mkdtempSync(join(tmpdir(), `plugin-eval-${plugin}-`));
const scratch = join(scratchRoot, plugin);
cpSync(join(root, 'plugins', plugin), scratch, { recursive: true, filter: (src) => !src.includes(`${join('evals', 'results')}`) });
for (const dep of deps) cpSync(join(root, 'plugins', dep), join(scratch, '.eval-deps', dep), { recursive: true, filter: (src) => !src.includes(`${join('evals')}`) });

for (const dir of caseDirs(join(scratch, 'evals'))) {
  const file = join(dir, 'prompt.md');
  const text = readFileSync(file, 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  const fm = m ? parseYaml(m[1]) ?? {} : {};
  const body = m ? m[2] : text;
  const toRoot = relative(dir, scratch) || '.';
  fm.plugins = [toRoot, ...deps.map((d) => join(toRoot, '.eval-deps', d))];
  writeFileSync(file, `---\n${stringifyYaml(fm)}---\n${body}`);
}

const resultsDir = join(root, 'plugins', plugin, 'evals', 'results');
mkdirSync(resultsDir, { recursive: true });
const out = join(resultsDir, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const args = ['plugin', 'eval', scratch, '--no-publish', '--trust-plugin', ...passthrough, '--json', out];
console.error(`claude ${args.join(' ')}`);
console.error(`dependencies loaded: ${deps.join(', ') || 'none'}`);
const r = spawnSync('claude', args, { stdio: 'inherit' });
rmSync(scratchRoot, { recursive: true, force: true });

if (existsSync(out)) {
  const result = JSON.parse(readFileSync(out, 'utf8'));
  for (const c of result.cases ?? []) {
    const score = c.aggregates?.score;
    const delta = c.aggregates?.delta;
    console.log(`${c.name.padEnd(36)} score ${score?.toFixed?.(2) ?? '—'}${delta != null ? `  Δ ${delta >= 0 ? '+' : ''}${delta.toFixed(2)}` : ''}`);
  }
  console.log(`result: ${relative(root, out)}  cost ≈ $${Number(result.costUsd ?? 0).toFixed(2)}  claude ${result.claudeVersion ?? '?'}`);
  if (writeReport) {
    const env = { ...process.env, EVAL_COMMAND: `node scripts/run-evals.mjs ${plugin} ${passthrough.join(' ')}`.trim() };
    const rep = spawnSync('node', [join(root, 'scripts', 'eval-report.mjs'), plugin, out], { stdio: 'inherit', env });
    process.exit(rep.status ?? 1);
  }
}
process.exit(r.status ?? 1);
