#!/usr/bin/env node
// Turn a `claude plugin eval --json` result into plugins/<name>/evals/REPORT.md, the release evidence that
// scripts/release.sh requires and the catalog shows as "last eval".
//
// Usage: node scripts/eval-report.mjs <plugin> <result.json> [--root <dir>] [--threshold <0..1>] [--append <result.json>...]
//   Several result files (for example a full run plus a separate negative-only run) can be merged with --append.
//   A case passes when its mean score across runs is at least the threshold (default 1; releases use 0.8 over
//   at least 5 runs, docs/RELEASES.md). Every grader that failed in any run is listed, so a case below 1.00 is
//   never hidden behind a pass.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export function summarize(results, { threshold = 1 } = {}) {
  const cases = [];
  let cost = 0;
  let duration = 0;
  let claudeVersion = null;
  let partial = false;
  for (const r of results) {
    if (r.partial) partial = true;
    cost += Number(r.costUsd ?? 0);
    duration += Number(r.durationSeconds ?? 0);
    claudeVersion ??= r.claudeVersion ?? null;
    for (const c of r.cases ?? []) {
      const withRuns = c.arms?.with ?? [];
      const failedGraders = {};
      for (const run of withRuns) {
        for (const g of run.graders ?? []) if (g.scored !== false && !g.passed) failedGraders[g.name] = (failedGraders[g.name] ?? 0) + 1;
      }
      cases.push({
        name: c.name,
        score: c.aggregates?.score ?? null,
        delta: c.aggregates?.delta ?? null,
        runs: withRuns.length,
        errors: withRuns.filter((w) => w.error || w.aborted).length,
        passed: c.aggregates?.score != null ? c.aggregates.score >= threshold - 1e-9 : false,
        failedGraders,
      });
    }
  }
  const passed = cases.filter((c) => c.passed).length;
  const minRuns = cases.length ? Math.min(...cases.map((c) => c.runs)) : 0;
  return { cases, passed, total: cases.length, cost, duration, claudeVersion, partial, threshold, minRuns };
}

function fmt(n, digits = 2) {
  return n == null ? '—' : Number(n).toFixed(digits);
}

export function render({ plugin, version, date, summary, command }) {
  const fm = [
    '---',
    `plugin: ${plugin}`,
    `version: ${version}`,
    `date: ${date}`,
    `claude_code: ${summary.claudeVersion ?? 'unknown'}`,
    `cases: ${summary.total}`,
    `passed: ${summary.passed}`,
    `threshold: ${summary.threshold ?? 1}`,
    `min_runs: ${summary.minRuns ?? 0}`,
    `partial: ${summary.partial}`,
    `cost_usd_estimate: ${fmt(summary.cost, 4)}`,
    '---',
  ].join('\n');
  const rows = summary.cases
    .map((c) => `| ${c.name} | ${fmt(c.score)} | ${c.delta == null ? '—' : (c.delta >= 0 ? '+' : '') + fmt(c.delta)} | ${c.runs} | ${c.errors} | ${c.passed ? 'pass' : '**fail**'} |`)
    .join('\n');
  const below = summary.cases.filter((c) => Object.keys(c.failedGraders ?? {}).length > 0);
  const belowText = below.length
    ? `\n### Graders that failed in some run\n\n${below
        .map((c) => `- ${c.name} (${fmt(c.score)}): ${Object.entries(c.failedGraders).map(([g, n]) => `${g} ×${n}`).join(', ')}`)
        .join('\n')}\n`
    : '\nNo grader failed in any run.\n';
  return `${fm}

# Eval report — ${plugin} ${version}

${summary.passed}/${summary.total} cases passed on Claude Code ${summary.claudeVersion ?? 'unknown'} (${date}): mean score
≥ ${fmt(summary.threshold ?? 1)} over at least ${summary.minRuns ?? 0} runs per case.
Estimated cost of the run at list price: $${fmt(summary.cost, 4)}; wall clock ${Math.round(summary.duration)} s.
${summary.partial ? '\n**The run was partial; do not release on it.**\n' : ''}
| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
${rows}
${belowText}
Command: \`${command}\`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const root = rootIdx >= 0 ? resolve(args[rootIdx + 1]) : resolve(here, '..');
  const appendIdx = args.indexOf('--append');
  const thresholdIdx = args.indexOf('--threshold');
  const threshold = thresholdIdx >= 0 ? Number(args[thresholdIdx + 1]) : 1;
  if (!(threshold > 0 && threshold <= 1)) {
    console.error('--threshold must be a number in (0, 1]');
    process.exit(2);
  }
  const valueIdx = new Set([rootIdx, thresholdIdx].filter((i) => i >= 0).map((i) => i + 1));
  const [plugin, first] = args.filter((a, i) => !a.startsWith('--') && !valueIdx.has(i));
  if (!plugin || !first) {
    console.error('usage: node scripts/eval-report.mjs <plugin> <result.json> [--append <result.json>...]');
    process.exit(2);
  }
  const appended = appendIdx >= 0 ? args.map((a, i) => [a, i]).filter(([a, i]) => i > appendIdx && !a.startsWith('--') && !valueIdx.has(i)).map(([a]) => a) : [];
  const files = [first, ...appended];
  const unique = [...new Set(files.map((f) => resolve(f)))];
  const results = unique.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const manifest = JSON.parse(readFileSync(join(root, 'plugins', plugin, '.claude-plugin', 'plugin.json'), 'utf8'));
  const summary = summarize(results, { threshold });
  const out = join(root, 'plugins', plugin, 'evals', 'REPORT.md');
  const command = process.env.EVAL_COMMAND ?? 'claude plugin eval . --no-publish --trust-plugin --runs 3';
  writeFileSync(out, render({ plugin, version: manifest.version, date: new Date().toISOString().slice(0, 10), summary, command }));
  console.log(`${out}: ${summary.passed}/${summary.total} passed${summary.partial ? ' (partial)' : ''}`);
  if (!existsSync(out)) process.exit(1);
  process.exit(summary.partial || summary.passed !== summary.total ? 1 : 0);
}
