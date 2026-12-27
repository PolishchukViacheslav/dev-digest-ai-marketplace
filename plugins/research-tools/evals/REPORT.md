---
plugin: research-tools
version: 1.0.3
date: 2026-12-27
claude_code: 2.1.332
cases: 2
passed: 2
threshold: 0.8
min_runs: 5
partial: false
cost_usd_estimate: 0.7736
---

# Eval report — research-tools 1.0.3

2/2 cases passed on Claude Code 2.1.332 (2026-12-27): mean score
≥ 0.80 over at least 5 runs per case.
Estimated cost of the run at list price: $0.7736; wall clock 23 s.

| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
| ignores-unit-conversion-question | 1.00 | — | 5 | 0 | pass |
| researcher-reports-missing-config | 1.00 | — | 5 | 0 | pass |

No grader failed in any run.

Command: `node scripts/run-evals.mjs research-tools --runs 5 --threshold 0.8 --ablation none -j 5`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
