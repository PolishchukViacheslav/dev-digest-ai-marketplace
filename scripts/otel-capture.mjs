#!/usr/bin/env node
// Minimal local OpenTelemetry receiver for Claude Code sessions: proves which plugin versions a session loaded
// (`claude_code.plugin_loaded` → plugin.version) and measures a workflow's tokens, calls and estimated cost
// (`claude_code.api_request`, `claude_code.tool_result`). No collector, no dependencies.
//
//   node scripts/otel-capture.mjs listen <out.jsonl> [--port 4318]      # start the receiver
//   eval "$(node scripts/otel-capture.mjs env [--port 4318])"            # telemetry variables for the session
//   claude -p "…"                                                        # run the session(s)
//   node scripts/otel-capture.mjs summary <out.jsonl> [--json]           # what was loaded and what it cost
//
// The receiver accepts OTLP/HTTP JSON on /v1/logs, /v1/metrics and /v1/traces and appends one line per
// log record / data point. Cost is Claude Code's list-price estimate; the provider's bill is the source of truth.
import { createServer } from 'node:http';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const [mode, ...rest] = isMain ? process.argv.slice(2) : [null];
const opt = (name, fallback) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : fallback);
const port = Number(opt('--port', 4318));

function value(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('intValue' in v) return Number(v.intValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('boolValue' in v) return v.boolValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(value);
  if ('kvlistValue' in v) return attrs(v.kvlistValue.values);
  return null;
}
function attrs(list = []) {
  return Object.fromEntries(list.map((a) => [a.key, value(a.value)]));
}

/** Flatten an OTLP/JSON export request into simple records. */
export function flatten(signal, body) {
  const out = [];
  if (signal === 'logs') {
    for (const rl of body.resourceLogs ?? []) {
      const resource = attrs(rl.resource?.attributes);
      for (const sl of rl.scopeLogs ?? []) {
        for (const r of sl.logRecords ?? []) {
          const a = attrs(r.attributes);
          out.push({ signal, name: a['event.name'] ?? value(r.body), time: a['event.timestamp'] ?? r.timeUnixNano, attributes: a, resource });
        }
      }
    }
  } else if (signal === 'metrics') {
    for (const rm of body.resourceMetrics ?? []) {
      const resource = attrs(rm.resource?.attributes);
      for (const sm of rm.scopeMetrics ?? []) {
        for (const m of sm.metrics ?? []) {
          const points = m.sum?.dataPoints ?? m.gauge?.dataPoints ?? m.histogram?.dataPoints ?? [];
          for (const p of points) out.push({ signal, name: m.name, value: p.asDouble ?? Number(p.asInt ?? p.sum ?? 0), attributes: attrs(p.attributes), resource });
        }
      }
    }
  } else if (signal === 'traces') {
    for (const rs of body.resourceSpans ?? []) {
      for (const ss of rs.scopeSpans ?? []) {
        for (const s of ss.spans ?? []) out.push({ signal, name: s.name, attributes: attrs(s.attributes), start: s.startTimeUnixNano, end: s.endTimeUnixNano });
      }
    }
  }
  return out;
}

export function summarize(records) {
  const sessions = new Set();
  const plugins = new Map();
  const byModel = new Map();
  const byAgent = new Map();
  let calls = 0;
  let cost = 0;
  let tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let tools = 0;
  let toolErrors = 0;
  let apiErrors = 0;
  for (const r of records.filter((r) => r.signal === 'logs')) {
    const a = r.attributes;
    if (a['session.id']) sessions.add(a['session.id']);
    const name = String(r.name ?? '').replace(/^claude_code\./, '');
    if (name === 'plugin_loaded') {
      const id = `${a['plugin.name']}@${a['marketplace.name'] ?? '?'}`;
      plugins.set(id, { plugin: a['plugin.name'], marketplace: a['marketplace.name'] ?? null, version: a['plugin.version'] ?? null, scope: a['plugin.scope'] ?? null, enabledVia: a.enabled_via ?? null });
    } else if (name === 'api_request') {
      calls++;
      const c = Number(a.cost_usd ?? 0);
      cost += c;
      tokens = {
        input: tokens.input + Number(a.input_tokens ?? 0),
        output: tokens.output + Number(a.output_tokens ?? 0),
        cacheRead: tokens.cacheRead + Number(a.cache_read_tokens ?? 0),
        cacheWrite: tokens.cacheWrite + Number(a.cache_creation_tokens ?? 0),
      };
      const m = byModel.get(a.model) ?? { calls: 0, cost: 0 };
      byModel.set(a.model, { calls: m.calls + 1, cost: m.cost + c });
      const raw = a['agent.name'];
      const agent = raw ? (String(raw).includes(':') || !a['plugin.name'] ? String(raw) : `${a['plugin.name']}:${raw}`) : 'main';
      const g = byAgent.get(agent) ?? { calls: 0, cost: 0 };
      byAgent.set(agent, { calls: g.calls + 1, cost: g.cost + c });
    } else if (name === 'tool_result') {
      tools++;
      if (a.success === false || a.success === 'false') toolErrors++;
    } else if (name === 'api_error') {
      apiErrors++;
    }
  }
  return {
    sessions: sessions.size,
    plugins: [...plugins.values()].sort((x, y) => String(x.plugin).localeCompare(String(y.plugin))),
    apiCalls: calls,
    apiErrors,
    toolCalls: tools,
    toolErrors,
    tokens,
    costUsd: Number(cost.toFixed(6)),
    byModel: Object.fromEntries([...byModel].map(([k, v]) => [k, { calls: v.calls, costUsd: Number(v.cost.toFixed(6)) }])),
    byAgent: Object.fromEntries([...byAgent].map(([k, v]) => [k, { calls: v.calls, costUsd: Number(v.cost.toFixed(6)) }])),
  };
}

if (!isMain) {
  // imported as a library (scripts/cost-experiment/run.mjs)
} else if (mode === 'listen') {
  const file = rest.find((a) => !a.startsWith('--') && a !== String(port));
  if (!file) {
    console.error('usage: otel-capture.mjs listen <out.jsonl> [--port 4318]');
    process.exit(2);
  }
  createServer((req, res) => {
    const signal = { '/v1/logs': 'logs', '/v1/metrics': 'metrics', '/v1/traces': 'traces' }[req.url];
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      if (req.method === 'POST' && signal) {
        try {
          for (const rec of flatten(signal, JSON.parse(body))) appendFileSync(file, `${JSON.stringify(rec)}\n`);
        } catch (e) {
          console.error(`skipped a ${signal} export that is not OTLP/JSON: ${e.message}`);
        }
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
  }).listen(port, '127.0.0.1', () => console.error(`OTLP/HTTP JSON receiver on http://127.0.0.1:${port} → ${file}`));
} else if (mode === 'env') {
  const lines = {
    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    OTEL_LOGS_EXPORTER: 'otlp',
    OTEL_METRICS_EXPORTER: 'otlp',
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
    OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${port}`,
    OTEL_LOGS_EXPORT_INTERVAL: '1000',
    OTEL_METRIC_EXPORT_INTERVAL: '5000',
    // Third-party plugin names and versions are redacted unless this is set.
    OTEL_LOG_TOOL_DETAILS: '1',
  };
  for (const [k, v] of Object.entries(lines)) console.log(`export ${k}=${v}`);
} else if (mode === 'summary') {
  const file = rest.find((a) => !a.startsWith('--'));
  const records = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const s = summarize(records);
  if (rest.includes('--json')) console.log(JSON.stringify(s, null, 2));
  else {
    console.log(`sessions: ${s.sessions}`);
    console.log('plugins loaded:');
    for (const p of s.plugins) console.log(`  ${p.plugin}@${p.marketplace}  version ${p.version ?? '(not reported)'}  scope ${p.scope ?? '-'}`);
    console.log(`api calls: ${s.apiCalls} (errors ${s.apiErrors}), tool calls: ${s.toolCalls} (errors ${s.toolErrors})`);
    console.log(`tokens: input ${s.tokens.input}, output ${s.tokens.output}, cache read ${s.tokens.cacheRead}, cache write ${s.tokens.cacheWrite}`);
    console.log(`estimated cost: $${s.costUsd.toFixed(4)}`);
    for (const [agent, v] of Object.entries(s.byAgent)) console.log(`  ${agent}: ${v.calls} calls, $${v.costUsd.toFixed(4)}`);
  }
} else {
  console.error('usage: otel-capture.mjs listen <out.jsonl> | env | summary <out.jsonl> [--json]');
  process.exit(2);
}
