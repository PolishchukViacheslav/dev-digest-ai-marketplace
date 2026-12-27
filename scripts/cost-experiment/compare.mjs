#!/usr/bin/env node
// Render the before/after comparison of two cost-experiment arms as Markdown (docs/COST-BASELINE.md).
//
// Usage: node scripts/cost-experiment/compare.mjs docs/cost-experiment/baseline.json docs/cost-experiment/optimized.json
//
// "Noise" is the spread of the baseline itself: a difference smaller than half the baseline's min–max range of the
// same metric is reported as within noise, never as a saving.
import { readFileSync } from 'node:fs';

const [aPath, bPath] = process.argv.slice(2);
if (!aPath || !bPath) {
  console.error('usage: compare.mjs <baseline.json> <optimized.json>');
  process.exit(2);
}
const A = JSON.parse(readFileSync(aPath, 'utf8'));
const B = JSON.parse(readFileSync(bPath, 'utf8'));

const usd = (n) => (n == null ? '—' : `$${n.toFixed(3)}`);
const sec = (n) => (n == null ? '—' : `${n.toFixed(0)} s`);
const num = (n, d = 1) => (n == null ? '—' : n.toFixed(d));
const pct = (a, b) => (a == null || b == null || a === 0 ? '—' : `${(((b - a) / a) * 100).toFixed(1)} %`);
const range = (arm, f) => {
  const v = arm.runs.map(f).filter((x) => typeof x === 'number');
  return v.length ? Math.max(...v) - Math.min(...v) : 0;
};

function verdict(metric, a, b, noise) {
  if (a == null || b == null) return 'n/a';
  const d = b - a;
  if (Math.abs(d) <= noise / 2) return 'within noise';
  return d < 0 ? 'lower' : 'higher';
}

const rows = [
  ['Runs', A.aggregate.runs, B.aggregate.runs, (x) => String(x), null],
  ['Quality gate passed', `${A.aggregate.passed}/${A.aggregate.runs}`, `${B.aggregate.passed}/${B.aggregate.runs}`, (x) => x, null],
  ['Critical failures', A.aggregate.criticalFailures.length, B.aggregate.criticalFailures.length, (x) => String(x), null],
  ['Median cost per run', A.aggregate.costMedianUsd, B.aggregate.costMedianUsd, usd, range(A, (r) => r.otelCostUsd)],
  ['p95 cost per run', A.aggregate.costP95Usd, B.aggregate.costP95Usd, usd, range(A, (r) => r.otelCostUsd)],
  ['Cost per successful workflow', A.aggregate.costPerSuccessfulWorkflowUsd, B.aggregate.costPerSuccessfulWorkflowUsd, usd, range(A, (r) => r.otelCostUsd)],
  ['Median latency', A.aggregate.latencyMedianS, B.aggregate.latencyMedianS, sec, range(A, (r) => r.wallMs / 1000)],
  ['p95 latency', A.aggregate.latencyP95S, B.aggregate.latencyP95S, sec, range(A, (r) => r.wallMs / 1000)],
  ['Mean API calls', A.aggregate.meanApiCalls, B.aggregate.meanApiCalls, (x) => num(x), range(A, (r) => r.apiCalls)],
  ['Mean tool calls', A.aggregate.meanToolCalls, B.aggregate.meanToolCalls, (x) => num(x), range(A, (r) => r.toolCalls)],
  ['API errors / retries', A.aggregate.apiErrors, B.aggregate.apiErrors, (x) => String(x), null],
  ['Mean input tokens (uncached)', A.aggregate.meanTokens.input, B.aggregate.meanTokens.input, (x) => num(x, 0), range(A, (r) => r.tokens.input)],
  ['Mean output tokens', A.aggregate.meanTokens.output, B.aggregate.meanTokens.output, (x) => num(x, 0), range(A, (r) => r.tokens.output)],
  ['Mean cache-read tokens', A.aggregate.meanTokens.cacheRead, B.aggregate.meanTokens.cacheRead, (x) => num(x, 0), range(A, (r) => r.tokens.cacheRead)],
  ['Mean cache-write tokens', A.aggregate.meanTokens.cacheWrite, B.aggregate.meanTokens.cacheWrite, (x) => num(x, 0), range(A, (r) => r.tokens.cacheWrite)],
];

const out = [];
out.push(`| Metric | Baseline (\`${A.commit.slice(0, 7)}\`) | Optimized (\`${B.commit.slice(0, 7)}\`) | Change | Verdict |`);
out.push('|---|---|---|---|---|');
for (const [name, a, b, fmt, noise] of rows) {
  const numeric = typeof a === 'number' && typeof b === 'number' && noise != null;
  out.push(`| ${name} | ${fmt(a)} | ${fmt(b)} | ${numeric ? pct(a, b) : '—'} | ${numeric ? verdict(name, a, b, noise) : (a === b ? 'same' : 'differs')} |`);
}
out.push('');
const perAgent = (arm) => {
  const acc = {};
  for (const r of arm.runs) for (const [k, v] of Object.entries(r.byAgent)) {
    const key = k.replace(/^sdd-engineering:sdd-engineering:/, 'sdd-engineering:');
    acc[key] = (acc[key] ?? 0) + v.costUsd;
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v / arm.runs.length]));
};
const pa = perAgent(A);
const pb = perAgent(B);
out.push('| Mean cost per run by session | Baseline | Optimized | Change |');
out.push('|---|---|---|---|');
for (const k of [...new Set([...Object.keys(pa), ...Object.keys(pb)])]) out.push(`| ${k} | ${usd(pa[k])} | ${usd(pb[k])} | ${pct(pa[k], pb[k])} |`);
out.push('');
out.push('Per run:');
out.push('');
out.push('| Arm | Run | Gate | Cost | Wall clock | API calls | Tool calls | Output tokens | Cache write |');
out.push('|---|---|---|---|---|---|---|---|---|');
for (const arm of [A, B]) for (const r of arm.runs) {
  out.push(`| ${arm.arm} | ${r.run} | ${r.gate.pass ? 'pass' : `fail: ${r.gate.failed.join(', ')}`} | ${usd(r.otelCostUsd)} | ${sec(r.wallMs / 1000)} | ${r.apiCalls} | ${r.toolCalls} | ${r.tokens.output} | ${r.tokens.cacheWrite} |`);
}
console.log(out.join('\n'));
