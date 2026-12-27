import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, render } from '../eval-report.mjs';

const run = (graders) => ({ graders: Object.entries(graders).map(([name, passed]) => ({ name, passed, scored: true })) });
const result = (cases) => ({ claudeVersion: '2.1.332', costUsd: 1, durationSeconds: 10, partial: false, cases });

test('a case passes when its mean score reaches the threshold, and failed graders are still listed', () => {
  // 4 of 5 runs pass every grader; the fifth fails one of two graders: mean 0.9
  const runs = [...Array(4).fill(run({ a: true, b: true })), run({ a: true, b: false })];
  const r = result([{ name: 'flaky', aggregates: { score: 0.9 }, arms: { with: runs } }]);

  // default threshold 1: the case fails
  assert.equal(summarize([r]).passed, 0);

  // threshold 0.8: the case passes, the failed grader is counted, and the report shows both
  const s = summarize([r], { threshold: 0.8 });
  assert.equal(s.passed, 1);
  assert.deepEqual(s.cases[0].failedGraders, { b: 1 });
  assert.equal(s.minRuns, 5);
  const md = render({ plugin: 'p', version: '1.0.0', date: '2026-12-27', summary: s, command: 'x' });
  assert.match(md, /^threshold: 0\.8$/m);
  assert.match(md, /^min_runs: 5$/m);
  assert.match(md, /- flaky \(0\.90\): b ×1/);
});

test('a case below the threshold fails, and a clean run says no grader failed', () => {
  const bad = result([{ name: 'bad', aggregates: { score: 0.7 }, arms: { with: [run({ a: false }), run({ a: true })] } }]);
  assert.equal(summarize([bad], { threshold: 0.8 }).passed, 0);

  const clean = summarize([result([{ name: 'ok', aggregates: { score: 1 }, arms: { with: [run({ a: true })] } }])], { threshold: 0.8 });
  assert.equal(clean.passed, 1);
  assert.match(render({ plugin: 'p', version: '1.0.0', date: 'd', summary: clean, command: 'x' }), /No grader failed in any run\./);
});
