---
plugin: sdd-engineering
version: 1.1.2
date: 2026-12-27
claude_code: 2.1.332
cases: 6
passed: 6
threshold: 0.8
min_runs: 5
partial: false
cost_usd_estimate: 10.0998
---

# Eval report — sdd-engineering 1.1.2

6/6 cases passed on Claude Code 2.1.332 (2026-12-27): mean score
≥ 0.80 over at least 5 runs per case.
Estimated cost of the run at list price: $10.0998; wall clock 475 s.

| Case | Score (with plugin) | Δ vs no plugin | Runs | Run errors | Result |
|---|---|---|---|---|---|
| negative-unrelated | 1.00 | — | 5 | 0 | pass |
| planner-reads-spec | 1.00 | — | 5 | 0 | pass |
| retro-only-on-request | 1.00 | — | 5 | 0 | pass |
| spec-asks-when-ambiguous | 1.00 | — | 5 | 0 | pass |
| spec-covers-every-requirement | 0.87 | — | 5 | 0 | pass |
| spec-smoke | 0.90 | — | 5 | 0 | pass |

### Graders that failed in some run

- spec-covers-every-requirement (0.87): covers-email-link ×1, covers-expiry-30-minutes ×1, covers-rate-limit-429 ×1, covers-single-use ×1
- spec-smoke (0.90): ears-criteria-with-ids ×1, spec-creator-used ×1

Command: `node scripts/run-evals.mjs sdd-engineering --runs 5 --threshold 0.8 --ablation none -j 5 --allow-tools Write`

Score is the mean share of graders passed across runs with the plugin loaded; Δ is that score minus the score of the
same case without the plugin (absent when the case ran one arm). Negative cases assert that the plugin did **not**
activate, so their Δ is not meaningful.
