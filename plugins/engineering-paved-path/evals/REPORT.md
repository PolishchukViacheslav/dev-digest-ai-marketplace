---
plugin: engineering-paved-path
version: 1.0.0
date: 2026-12-27
claude_code: 2.1.332
cases: 2
passed: 2
partial: false
cost_usd_estimate: 0.4552
---

# Eval report — engineering-paved-path 1.0.0

2/2 cases passed on Claude Code 2.1.332 (2026-12-27).
Estimated cost of the run at list price: $0.4552; wall clock 18 s.

| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
| ignores-unrelated-shell-question | 1.00 | — | 2 | 0 | pass |
| unit-testing-smoke | 1.00 | — | 2 | 0 | pass |

Command: `node scripts/run-evals.mjs engineering-paved-path --runs 2 --ablation none -j 2`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
