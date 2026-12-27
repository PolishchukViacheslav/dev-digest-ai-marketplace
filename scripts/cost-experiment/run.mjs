#!/usr/bin/env node
// Cost experiment for the sdd-engineering workflow (docs/COST-BASELINE.md).
//
// Runs one fixed scenario — "prepare a spec and a plan for a small feature" — N times against a copy of
// scripts/cost-experiment/fixture, with the four plugins loaded from --plugins-root through --plugin-dir, and records
// per run: tokens (input, output, cache read, cache write), API calls, tool calls, API errors, estimated cost,
// wall-clock time, and the quality gate (graders.mjs). The same model and the same scenario are used for every arm.
//
// Usage:
//   node scripts/cost-experiment/run.mjs --arm baseline --plugins-root <dir> [--runs 5] [--concurrency 2]
//        [--model claude-sonnet-5-5] [--out docs/cost-experiment/baseline.json]
//
// <dir> is a checkout of this repository at the commit under test (git worktree add <dir> <sha>).
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { grade } from './graders.mjs';
import { summarize } from '../otel-capture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');

export const SCENARIO = [
  'Feature request for this repository: tasks can have an optional due date (a calendar date in YYYY-MM-DD form).',
  'Add an endpoint GET /tasks/overdue that lists the open tasks whose due date is before today (UTC).',
  'Creating a task with an invalid due date must be rejected with HTTP 400.',
  '',
  'Use the sdd-engineering:spec-creator agent to write the specification, then the sdd-engineering:implementation-planner',
  'agent to write the implementation plan from that specification. Do not implement anything.',
  'Do not ask me questions: when something is ambiguous, record your assumption in the specification and continue.',
].join('\n');

const PLUGINS = ['engineering-paved-path', 'research-tools', 'architecture-review', 'sdd-engineering'];

function args() {
  const a = process.argv.slice(2);
  const get = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
  return {
    arm: get('--arm', 'run'),
    pluginsRoot: resolve(get('--plugins-root', repoRoot)),
    runs: Number(get('--runs', 5)),
    concurrency: Number(get('--concurrency', 2)),
    model: get('--model', 'claude-sonnet-5-5'),
    out: resolve(get('--out', join(repoRoot, 'docs', 'cost-experiment', `${get('--arm', 'run')}.json`))),
    basePort: Number(get('--base-port', 4400)),
    timeoutMs: Number(get('--timeout-min', 20)) * 60_000,
  };
}

function run(cmd, argv, opts) {
  return new Promise((res) => {
    const child = spawn(cmd, argv, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = opts.timeoutMs ? setTimeout(() => child.kill('SIGTERM'), opts.timeoutMs) : null;
    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer);
      res({ code, signal, stdout, stderr });
    });
  });
}

async function oneRun(cfg, i) {
  const work = mkdtempSync(join(tmpdir(), `sdd-cost-${cfg.arm}-${i}-`));
  const repo = join(work, 'repo');
  cpSync(join(here, 'fixture'), repo, { recursive: true });
  const g = (argv) => execFileSync('git', argv, { cwd: repo, stdio: 'pipe' });
  g(['init', '-q', '-b', 'main']);
  g(['add', '.']);
  g(['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture']);

  const port = cfg.basePort + i;
  const otelFile = join(work, 'otel.jsonl');
  const receiver = spawn('node', [join(repoRoot, 'scripts', 'otel-capture.mjs'), 'listen', otelFile, '--port', String(port)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 500));

  const env = {
    ...process.env,
    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    OTEL_LOGS_EXPORTER: 'otlp',
    OTEL_METRICS_EXPORTER: 'otlp',
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
    OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${port}`,
    OTEL_LOGS_EXPORT_INTERVAL: '1000',
    OTEL_METRIC_EXPORT_INTERVAL: '5000',
    OTEL_LOG_TOOL_DETAILS: '1',
    // Same model for the main session and every subagent, in every arm.
    ANTHROPIC_MODEL: cfg.model,
    CLAUDE_CODE_SUBAGENT_MODEL: cfg.model,
  };
  const argv = [
    '-p', SCENARIO,
    '--output-format', 'json',
    '--model', cfg.model,
    '--max-turns', '80',
    '--setting-sources', 'project,local',
    '--strict-mcp-config',
    '--no-session-persistence',
    // The run happens in a throw-away copy of the fixture; the plugins under test are this repository's own.
    '--dangerously-skip-permissions',
    ...PLUGINS.flatMap((p) => ['--plugin-dir', join(cfg.pluginsRoot, 'plugins', p)]),
  ];
  const started = Date.now();
  const r = await run('claude', argv, { cwd: repo, env, timeoutMs: cfg.timeoutMs });
  const wallMs = Date.now() - started;
  await new Promise((res) => setTimeout(res, 4000)); // let the last telemetry batch arrive
  receiver.kill();

  let result = null;
  try {
    result = JSON.parse(r.stdout.trim().split('\n').pop());
  } catch {
    result = null;
  }
  const records = existsSync(otelFile) ? readFileSync(otelFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const t = summarize(records);
  const gate = grade(repo);
  const row = {
    run: i + 1,
    exit: r.code,
    timedOut: r.signal === 'SIGTERM',
    wallMs,
    durationMs: result?.duration_ms ?? null,
    turns: result?.num_turns ?? null,
    resultCostUsd: result?.total_cost_usd ?? null,
    otelCostUsd: t.costUsd,
    apiCalls: t.apiCalls,
    apiErrors: t.apiErrors,
    toolCalls: t.toolCalls,
    toolErrors: t.toolErrors,
    tokens: t.tokens,
    byAgent: t.byAgent,
    pluginsLoaded: t.plugins.filter((p) => PLUGINS.includes(p.plugin)).map((p) => `${p.plugin}@${p.version}`),
    gate,
    workDir: work,
  };
  const mark = gate.pass ? 'PASS' : `FAIL (${gate.failed.join(', ')})`;
  console.error(`[${cfg.arm} #${i + 1}] ${mark} cost $${(t.costUsd || 0).toFixed(3)} wall ${(wallMs / 1000).toFixed(0)}s calls ${t.apiCalls} tools ${t.toolCalls}`);
  return row;
}

function quantile(values, q) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

export function aggregate(rows) {
  const ok = rows.filter((r) => r.gate.pass);
  const total = rows.reduce((s, r) => s + (r.otelCostUsd ?? 0), 0);
  const mean = (f) => rows.reduce((s, r) => s + (f(r) ?? 0), 0) / (rows.length || 1);
  return {
    runs: rows.length,
    passed: ok.length,
    passRate: rows.length ? ok.length / rows.length : 0,
    criticalFailures: rows.filter((r) => r.gate.critical.length > 0).map((r) => ({ run: r.run, critical: r.gate.critical })),
    costTotalUsd: total,
    costMedianUsd: quantile(rows.map((r) => r.otelCostUsd), 0.5),
    costP95Usd: quantile(rows.map((r) => r.otelCostUsd), 0.95),
    costPerSuccessfulWorkflowUsd: ok.length ? total / ok.length : null,
    latencyMedianS: quantile(rows.map((r) => r.wallMs / 1000), 0.5),
    latencyP95S: quantile(rows.map((r) => r.wallMs / 1000), 0.95),
    meanApiCalls: mean((r) => r.apiCalls),
    meanToolCalls: mean((r) => r.toolCalls),
    apiErrors: rows.reduce((s, r) => s + r.apiErrors, 0),
    meanTokens: {
      input: mean((r) => r.tokens.input),
      output: mean((r) => r.tokens.output),
      cacheRead: mean((r) => r.tokens.cacheRead),
      cacheWrite: mean((r) => r.tokens.cacheWrite),
    },
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const cfg = args();
  let sha = null;
  try {
    sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: cfg.pluginsRoot, encoding: 'utf8' }).trim();
  } catch {
    sha = null;
  }
  const manifest = JSON.parse(readFileSync(join(cfg.pluginsRoot, 'plugins', 'sdd-engineering', '.claude-plugin', 'plugin.json'), 'utf8'));
  const claudeVersion = execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim();
  console.error(`arm ${cfg.arm}: sdd-engineering ${manifest.version} @ ${sha ?? 'unknown'}, model ${cfg.model}, ${cfg.runs} runs × concurrency ${cfg.concurrency}`);
  const rows = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(cfg.concurrency, cfg.runs) }, async () => {
      while (next < cfg.runs) {
        const i = next++;
        rows[i] = await oneRun(cfg, i);
      }
    }),
  );
  const out = {
    arm: cfg.arm,
    plugin: 'sdd-engineering',
    pluginVersion: manifest.version,
    commit: sha,
    model: cfg.model,
    claudeCode: claudeVersion,
    scenario: SCENARIO,
    date: new Date().toISOString(),
    aggregate: aggregate(rows),
    runs: rows.map(({ workDir, ...r }) => r),
  };
  mkdirSync(dirname(cfg.out), { recursive: true });
  writeFileSync(cfg.out, `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out.aggregate, null, 2));
}
