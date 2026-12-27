---
plugin: research-tools
version: 1.0.1
date: 2026-12-27
claude_code: 2.1.332
cases: 2
passed: 2
partial: false
cost_usd_estimate: 0.3029
---

# Eval report — research-tools 1.0.1

2/2 cases passed on Claude Code 2.1.332 (2026-12-27).
Estimated cost of the run at list price: $0.3029; wall clock 22 s.

| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
| ignores-unit-conversion-question | 1.00 | — | 2 | 0 | pass |
| researcher-reports-missing-config | 1.00 | — | 2 | 0 | pass |

Command: `node scripts/run-evals.mjs research-tools --runs 2 --ablation none -j 2`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
