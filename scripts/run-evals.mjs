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
//   --report   write plugins/<plugin>/evals/REPORT.md from the result (scripts/eval-report.mjs); a --threshold
//              option is passed to it too (release: --runs 5 --threshold 0.8, docs/RELEASES.md)
//   Default options: --no-publish --trust-plugin. The JSON result goes to plugins/<plugin>/evals/results/<ts>.json.
//
// Installed copies (smoke eval in a consumer project after install, update or rollback):
//   node scripts/run-evals.mjs --installed <plugin>@<marketplace> [--project <dir>] [claude plugin eval options]
//   Reads `claude plugin list --json` in <dir> (default: the current directory) and evaluates the installed cache
//   copies of the plugin and of its dependencies — the exact bytes that project loads. `claude plugin eval
//   <plugin>@<marketplace>` alone (Claude Code 2.1.332) runs in an isolated configuration without the dependencies,
//   so a plugin that declares any stays disabled there. The JSON result goes to the OS temp directory.
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const installedIdx = argv.indexOf('--installed');
const installedId = installedIdx >= 0 ? argv[installedIdx + 1] : null;
const projectIdx = argv.indexOf('--project');
const projectDir = resolve(projectIdx >= 0 ? argv[projectIdx + 1] : process.cwd());
const consumed = new Set([
  ...(installedIdx >= 0 ? [installedIdx, installedIdx + 1] : []),
  ...(projectIdx >= 0 ? [projectIdx, projectIdx + 1] : []),
]);
const positional = argv.filter((a, i) => !consumed.has(i));
const plugin = installedId ? installedId.split('@')[0] : positional[0];
const rest = installedId ? positional : positional.slice(1);
if (!plugin || plugin.startsWith('--')) {
  console.error('usage: node scripts/run-evals.mjs <plugin> [--report] [claude plugin eval options]\n       node scripts/run-evals.mjs --installed <plugin>@<marketplace> [--project <dir>] [claude plugin eval options]');
  process.exit(2);
}
const writeReport = !installedId && rest.includes('--report');
const passthrough = rest.filter((a) => a !== '--report');

/** Source directory of a plugin: this repository's working copy, or the installed cache copy in the project. */
let installed = null;
if (installedId) {
  const marketplace = installedId.split('@')[1];
  const list = JSON.parse(spawnSync('claude', ['plugin', 'list', '--json'], { cwd: projectDir, encoding: 'utf8' }).stdout);
  installed = new Map(
    list
      .filter((p) => p.id.endsWith(`@${marketplace}`) && p.enabled !== false && (!p.projectPath || resolve(p.projectPath) === projectDir))
      .map((p) => [p.id.split('@')[0], p.installPath]),
  );
  if (!installed.has(plugin)) {
    console.error(`${installedId} is not installed and enabled in ${projectDir} (claude plugin list --json)`);
    process.exit(1);
  }
}
const dirOf = (name) => (installed ? installed.get(name) : join(root, 'plugins', name));
const manifestOf = (name) => {
  const dir = dirOf(name);
  if (!dir) throw new Error(`dependency ${name} is not installed in ${projectDir}`);
  return JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8'));
};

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
cpSync(dirOf(plugin), scratch, { recursive: true, filter: (src) => !src.includes(`${join('evals', 'results')}`) });
for (const dep of deps) cpSync(dirOf(dep), join(scratch, '.eval-deps', dep), { recursive: true, filter: (src) => !src.includes(`${join('evals')}`) });
if (installed) console.error(`installed copies: ${[plugin, ...deps].map((n) => `${n} (${manifestOf(n).version})`).join(', ')}`);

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

const resultsDir = installed ? mkdtempSync(join(tmpdir(), `plugin-eval-results-${plugin}-`)) : join(root, 'plugins', plugin, 'evals', 'results');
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
    const tIdx = passthrough.indexOf('--threshold');
    const thresholdArgs = tIdx >= 0 ? ['--threshold', passthrough[tIdx + 1]] : [];
    const rep = spawnSync('node', [join(root, 'scripts', 'eval-report.mjs'), plugin, out, ...thresholdArgs], { stdio: 'inherit', env });
    process.exit(rep.status ?? 1);
  }
}
process.exit(r.status ?? 1);
