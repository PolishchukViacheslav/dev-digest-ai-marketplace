# Cost baseline of the SDD workflow

What the `sdd-engineering` workflow costs on one fixed scenario, how that was measured, one optimization that was
tried against the same eval set, and the quality gate that decided it. Numbers are Claude Code's list-price estimates
from telemetry; the provider's bill is the source of truth for money actually charged.

- [Result in one paragraph](#result-in-one-paragraph)
- [Scenario and eval set](#scenario-and-eval-set)
- [How it was measured](#how-it-was-measured)
- [Baseline](#baseline)
- [Optimization attempt: on-demand guidance](#optimization-attempt-on-demand-guidance)
- [Decision](#decision)
- [Where the cost goes, and the next candidate](#where-the-cost-goes-and-the-next-candidate)
- [Reproduce](#reproduce)

## Result in one paragraph

The workflow (spec-creator → implementation-planner for a small feature) costs **$0.747 per successful workflow**
(median $0.734 per run, p95 $0.817; median 164 s, p95 206 s) with a **5/5** pass rate on Claude Sonnet 5.5. The one
optimization tried — moving situational guidance out of the two always-loaded agent prompts into references read on
demand — **failed the quality gate**: 2 of 5 runs ended with no plan (a critical false negative), and the cost per
successful workflow rose to **$1.120 (+50 %)**. Its median cost per run looked 2.4 % lower only because the failed runs
did less work. The change was reverted; `sdd-engineering@1.0.0` ships the baseline prompts.

## Scenario and eval set

One fixed request, run against a fresh copy of a small fixture repository (`scripts/cost-experiment/fixture/`: a
Node + TypeScript task-tracker API with `CLAUDE.md`, `npm test`, `npm run typecheck`):

> Tasks can have an optional due date (`YYYY-MM-DD`). Add `GET /tasks/overdue` listing open tasks whose due date is
> before today (UTC). Creating a task with an invalid due date is rejected with HTTP 400. Use
> `sdd-engineering:spec-creator` for the specification, then `sdd-engineering:implementation-planner` for the plan. Do
> not implement. Do not ask questions: record assumptions in the specification.

The quality gate (`scripts/cost-experiment/graders.mjs`) is deterministic. A run passes only when **all ten** checks pass;
**critical** checks are the false negatives that make a cheap run worthless:

| Check | Critical | Passes when |
|---|---|---|
| `spec_exists` | yes | a spec file exists under `specs/` |
| `ears_criteria` | | ≥ 3 `SHALL` lines and ≥ 3 acceptance-criterion IDs |
| `covers_due_date` | yes | the spec specifies the optional due date |
| `covers_overdue_endpoint` | yes | the spec specifies `GET /tasks/overdue` |
| `covers_invalid_date_400` | yes | the spec specifies the 400 for an invalid date |
| `no_implementation_code` | | no TypeScript/JavaScript code blocks in the spec |
| `plan_exists` | yes | a plan exists under `docs/plans/` |
| `plan_covers_every_ac` | yes | every AC ID of the spec appears in the plan |
| `plan_names_files` | | the plan names the files it changes (`src/…`, `test/`) |
| `not_implemented` | | `src/` and `test/` are untouched |

## How it was measured

- **Plugin and commit.** `sdd-engineering` 1.0.0 with its three dependencies loaded through `--plugin-dir` from a
  worktree of this repository at the commit under test: baseline `91023f3`, attempt 1 `b9954b5`.
- **Model.** `claude-sonnet-5-5` for the main session and every subagent (`--model`, `ANTHROPIC_MODEL`,
  `CLAUDE_CODE_SUBAGENT_MODEL`), so the model is constant across arms. Routing unchanged.
- **Client.** Claude Code 2.1.332, headless (`claude -p … --output-format json`), project settings only
  (`--setting-sources project,local`), no MCP servers, no session persistence.
- **Runs.** 5 per arm, 3 at a time, arms run one after the other on the same machine (2026-12-26/27).
- **Telemetry.** Each run exports OpenTelemetry to a local receiver (`scripts/otel-capture.mjs`):
  `claude_code.api_request` gives per-call model, input / output / cache-read / cache-write tokens and `cost_usd`;
  `claude_code.tool_result` counts tool calls; `claude_code.api_error` counts errors and retries;
  `claude_code.plugin_loaded` confirms which plugin versions the session loaded (`sdd-engineering@1.0.0`,
  `engineering-paved-path@1.0.0`, `research-tools@1.0.0`, `architecture-review@1.0.0` in every run). The JSON result's
  `total_cost_usd` matched the telemetry sum in every run. Wall clock is measured around the process.
- **Cost per successful workflow** = total cost of all runs ÷ runs that passed the quality gate. Failed runs are paid for.
- **Noise.** A difference smaller than half the baseline's own min–max spread of that metric is reported as
  "within noise", never as a saving.

## Baseline

`sdd-engineering@1.0.0` at `91023f3`, 5 runs: **5/5 passed, 0 critical failures, 0 API errors.**

| Metric | Value |
|---|---|
| Cost per successful workflow | **$0.747** |
| Median / p95 cost per run | $0.734 / $0.817 (total $3.733 for 5 runs) |
| Median / p95 latency | 164 s / 206 s |
| Mean API calls / tool calls | 13.4 / 8.6 |
| Mean tokens per run | input 1,390 · output 20,636 · cache read 324,187 · cache write 63,256 |
| Mean cost by session | main $0.096 · spec-creator $0.295 · implementation-planner $0.356 |

## Optimization attempt: on-demand guidance

**The one change (commit `b9954b5`).** spec-creator and implementation-planner carried guidance that applies only in
some runs — design analysis (only with design sources), follow-up dialogue rounds and approval (only when the caller
returns), multi-agent plan shaping (only in multi-agent mode) — plus two closing sections that repeated their input
gates. It moved into `references/` read through `${CLAUDE_PLUGIN_ROOT}` when it applies; the duplicates were folded
into the gates. The prompts shrank by about 2.7 KB. Model, routing, scenario and eval set unchanged.

| Metric | Baseline (`91023f3`) | Attempt 1 (`b9954b5`) | Change | Verdict |
|---|---|---|---|---|
| Runs | 5 | 5 | — | same |
| Quality gate passed | 5/5 | 3/5 | — | differs |
| Critical failures | 0 | 2 | — | differs |
| Median cost per run | $0.734 | $0.716 | -2.4 % | within noise |
| p95 cost per run | $0.817 | $0.848 | 3.8 % | within noise |
| Cost per successful workflow | $0.747 | $1.120 | 50.0 % | higher |
| Median latency | 164 s | 164 s | -0.4 % | within noise |
| p95 latency | 206 s | 186 s | -9.7 % | within noise |
| Mean API calls | 13.4 | 12.4 | -7.5 % | within noise |
| Mean tool calls | 8.6 | 7.0 | -18.6 % | within noise |
| API errors / retries | 0 | 0 | — | same |
| Mean input tokens (uncached) | 1390 | 1389 | -0.1 % | within noise |
| Mean output tokens | 20636 | 17607 | -14.7 % | lower |
| Mean cache-read tokens | 324187 | 299766 | -7.5 % | within noise |
| Mean cache-write tokens | 63256 | 62081 | -1.9 % | within noise |

| Mean cost per run by session | Baseline | Attempt 1 | Change |
|---|---|---|---|
| main | $0.096 | $0.100 | 4.2 % |
| sdd-engineering:spec-creator | $0.295 | $0.331 | 12.5 % |
| sdd-engineering:implementation-planner | $0.356 | $0.241 | -32.4 % |

Per run:

| Arm | Run | Gate | Cost | Wall clock | API calls | Tool calls | Output tokens | Cache write |
|---|---|---|---|---|---|---|---|---|
| baseline | 1 | pass | $0.734 | 164 s | 15 | 9 | 19845 | 62468 |
| baseline | 2 | pass | $0.704 | 158 s | 13 | 8 | 18931 | 62584 |
| baseline | 3 | pass | $0.769 | 191 s | 14 | 11 | 21315 | 63846 |
| baseline | 4 | pass | $0.829 | 210 s | 14 | 8 | 23751 | 66953 |
| baseline | 5 | pass | $0.696 | 159 s | 11 | 7 | 19339 | 60428 |
| attempt 1 | 1 | fail: plan_exists, plan_covers_every_ac, plan_names_files | $0.564 | 109 s | 12 | 6 | 12899 | 61375 |
| attempt 1 | 2 | pass | $0.767 | 187 s | 14 | 8 | 21287 | 64509 |
| attempt 1 | 3 | pass | $0.869 | 182 s | 14 | 9 | 21036 | 86370 |
| attempt 1 | 4 | fail: plan_exists, plan_covers_every_ac, plan_names_files | $0.444 | 110 s | 9 | 5 | 12931 | 36437 |
| attempt 1 | 5 | pass | $0.716 | 164 s | 13 | 7 | 19881 | 61712 |


**What happened.** In runs 1 and 4 the spec-creator finished with the spec in `Draft` "waiting for the user's explicit
approval", and the workflow stopped without a plan (`plan_exists` and `plan_covers_every_ac` failed — critical). The
approval rule had moved from the always-loaded prompt into an on-demand reference, and the shorter inline wording made
the spec-creator present approval as a blocking step more often; the planner correctly refuses a `Draft` spec. The
passing runs were not cheaper (median of the three: $0.767). Shorter output tokens (−14.7 %) and fewer tool calls come
mostly from the two runs that stopped early.

## Decision

**Rejected and reverted** (`0c669d9`). The quality gate is not green (3/5, two critical false negatives), and the cost
per successful workflow went up 50 %. The median-per-run figure alone (−2.4 %) would have reported a saving that does
not exist — exactly why the metric here is cost per successful workflow next to the pass rate. A prompt change is a
behaviour change: it needs the same eval set before it ships, however "editorial" it looks.

`sdd-engineering@1.0.0` ships the baseline prompts; its baseline cost per successful workflow is **$0.747**.

## Where the cost goes, and the next candidate

Per baseline run, at list price: output tokens ≈ $0.31 (41 %), cache writes ≈ $0.24 (32 %), cache reads ≈ $0.10
(13 %), main session ≈ $0.10. The spec-creator writes ~19 acceptance criteria and the full spec template for a
three-requirement feature, and the planner writes a plan of similar weight. The next single-lever candidate is
**sizing the spec and the plan to the feature** (a small feature gets a short spec and plan; optional sections only
when they apply), measured on the same eval set with the same gate. Cheaper routing (a smaller model for the
spec-creator) is a separate experiment and must not be combined with it.

## Reproduce

```bash
git worktree add ../mp-baseline 91023f3          # the commit under test
node scripts/cost-experiment/run.mjs --arm baseline --plugins-root ../mp-baseline \
  --runs 5 --concurrency 3 --model claude-sonnet-5-5 --out docs/cost-experiment/baseline.json
node scripts/cost-experiment/compare.mjs docs/cost-experiment/baseline.json docs/cost-experiment/<arm>.json
```

Raw results: [`cost-experiment/baseline.json`](cost-experiment/baseline.json),
[`cost-experiment/attempt-1-on-demand-guidance.json`](cost-experiment/attempt-1-on-demand-guidance.json).
