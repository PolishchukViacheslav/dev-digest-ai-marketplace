---
plugin: sdd-engineering
version: 1.1.0
date: 2026-12-27
claude_code: 2.1.332
cases: 6
passed: 6
partial: false
cost_usd_estimate: 4.1241
---

# Eval report — sdd-engineering 1.1.0

6/6 cases passed on Claude Code 2.1.332 (2026-12-27).
Estimated cost of the run at list price: $4.1241; wall clock 336 s.

| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
| negative-unrelated | 1.00 | — | 2 | 0 | pass |
| planner-reads-spec | 1.00 | — | 2 | 0 | pass |
| retro-only-on-request | 1.00 | — | 2 | 0 | pass |
| spec-asks-when-ambiguous | 1.00 | — | 2 | 0 | pass |
| spec-covers-every-requirement | 1.00 | — | 2 | 0 | pass |
| spec-smoke | 1.00 | — | 2 | 0 | pass |

Command: `node scripts/run-evals.mjs sdd-engineering --runs 2 --ablation none -j 3 --allow-tools Write`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
