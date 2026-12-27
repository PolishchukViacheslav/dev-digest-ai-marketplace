# SDD Engineering

Spec-driven development for Claude Code: a feature goes from a request to an approved spec, an approved plan,
reviewed code and a verification matrix that proves every acceptance criterion.

## Use case

For engineers and tech leads who want an AI-assisted feature to be specified before it is planned, planned
before it is built, and verified against the spec before it is merged. The plugin answers one question: "how
do we take a feature from request to verified implementation?"

- The **spec** says WHAT and WHY in EARS acceptance criteria with stable IDs (`LX-AC1`, `LX-AC2`, …).
- The **plan** says HOW, task by task, and every task names the criteria it satisfies.
- The **run** implements the plan in waves, runs the repository's own checks, passes an architecture gate,
  and ends with an AC → task → test → commit matrix.

People approve the spec and the plan. Agents never self-approve.

## Components

| Component | Kind | What it does | Why it is in this plugin |
|---|---|---|---|
| `spec-creator` | agent (opus) | Writes one spec with EARS criteria, provenance, budgets and edge cases; asks clarifying questions instead of guessing; does not finish while a mandatory requirement has no acceptance criterion (`Requirement coverage` table, since 1.1.0). Writes only the spec file. | First step of the workflow |
| `implementation-planner` | agent (opus) | Reads an Approved spec and writes a phased, file-specific plan with owned paths, a task DAG, the repository's verification commands and an AC coverage table. Refuses unapproved specs; never invents requirements. Writes only the plan file. | Second step |
| `implementer` | agent (sonnet) | Implements one plan task inside its owned paths and self-verifies with the repository's own tests. | Third step, dispatched by `run-plan` |
| `plan-verifier` | agent (sonnet), read-only | Final gate: proves every spec criterion is implemented, tested and committed. | Last step |
| `run-plan` | skill, manual | Orchestrates implementer waves, per-wave checks, the architecture gate and the verifier. | Ties the steps together |
| `workflow-retro` | skill, manual, + `scripts/analyze_journals.py` | Measures a finished run (tokens, tool calls, parallelism, duplicated reads) and proposes changes. | Improves the workflow itself |
| `engineering-insights` | skill | Appends non-obvious findings to the nearest `INSIGHTS.md`; often writes nothing. | Feeds the next run's planners and implementers |

No hooks and no MCP servers.

### Dependencies

```text
sdd-engineering 1.1.3
├── engineering-paved-path ^1.0.0   skills the planner and implementer load per task
│                                   (typescript-expert, react-*, unit-testing, fastify-best-practices,
│                                    onion-architecture, drizzle-orm-patterns, postgresql-table-design,
│                                    zod, security, mermaid-diagram)
├── research-tools ^1.0.0           research-tools:researcher — delegated discovery for spec-creator
│                                   and implementation-planner
└── architecture-review ^1.0.0      architecture-review:architecture-reviewer — the review gate in run-plan
```

`claude plugin install` installs the three dependencies automatically from this marketplace.

## How the pieces work together

```mermaid
flowchart TD
    R["Feature request"] --> SC["sdd-engineering:spec-creator"]
    SC -- "ambiguous request" --> Q["Clarifying questions to the user"]
    Q --> SC
    SC --> S["Spec: specs/YYYY-MM-DD-slug.md<br/>Draft → Approved by a person"]
    S --> IP["sdd-engineering:implementation-planner"]
    IP --> P["Plan: docs/plans/slug.md<br/>Draft → Approved by a person"]
    P --> RP["/sdd-engineering:run-plan"]
    RP --> IM["sdd-engineering:implementer<br/>one per task, waves on disjoint owned paths"]
    IM --> CK["Per-wave checks: repository's own<br/>typecheck + unit tests, git state"]
    CK -- "next wave" --> IM
    CK --> AR["architecture-review:architecture-reviewer<br/>gate, at most 2 fix rounds"]
    AR -- "critical / high" --> IM
    AR --> PV["sdd-engineering:plan-verifier"]
    PV --> V["docs/plans/slug.verify.md<br/>AC → task → test → commit"]
    V -.-> WR["/sdd-engineering:workflow-retro<br/>optional, manual"]
    V -.-> EI["sdd-engineering:engineering-insights<br/>INSIGHTS.md, often nothing"]

    RS["research-tools:researcher"] -. "delegated discovery" .-> SC
    RS -. "delegated discovery" .-> IP
    EP["engineering-paved-path:* skills"] -. "loaded per task" .-> IP
    EP -. "loaded per task" .-> IM
    EI -. "read at the start of the next task" .-> IM
```

### Where the workflow writes

| Output | Default location | Override |
|---|---|---|
| Spec | `specs/<YYYY-MM-DD>-<slug>.md` | a path you give, or the spec location in your repository's `CLAUDE.md` / `AGENTS.md` |
| Plan | `docs/plans/<slug>.md` | a path you give, or the plan location in your `CLAUDE.md` / `AGENTS.md` |
| Verification matrix | `<plan dir>/<slug>.verify.md` | follows the plan |
| Code and tests | only the `Owned paths` of each plan task | the plan |
| Insights | nearest `INSIGHTS.md` above the touched files, else the repository root | — |
| Retro ledger | `docs/retros/ledger.md` | `ledger:<path>`, or the location in your `CLAUDE.md` / `AGENTS.md` |
| Run diff for the reviewer | `<git dir>/run-plan-<slug>.diff` (inside `.git`, never committed) | — |

Nothing is written inside the plugin directory.

### How it finds your repository's commands

The planner records test, typecheck and lint commands per area in the plan's `Verification commands`
table. It looks, in order, at your brief, `CLAUDE.md` / `AGENTS.md` (root and per package), `README.md` /
`CONTRIBUTING.md`, package manifest scripts (`package.json`, `pyproject.toml`, `Cargo.toml`, …),
`Makefile` / `justfile` / `Taskfile`, and CI workflows. When an area has no test command, the planner, the
implementer, `run-plan` and the plan-verifier all report `UNVERIFIED: no test command found` instead of
claiming success, and none of them invents a command. Adding your commands to `CLAUDE.md` or `AGENTS.md` is
the most reliable way to make them found.

## Requirements

- Claude Code **2.1.110 or later** (version-constrained plugin dependencies). See
  [COMPATIBILITY.md](COMPATIBILITY.md).
- `git` in the repository (the verifier reads `git log` / `git diff`; `run-plan` checks `git status`).
- `python3` (3.8+, standard library only) for `workflow-retro` in `deep` mode. Everything else works without
  it.
- Network: none of its own; spec-creator and implementation-planner delegate internet lookups to
  `research-tools:researcher` (`WebSearch`, `WebFetch`). Secret slots: none.
- Your repository's own toolchain for its tests; the plugin installs nothing.

## Installation

User scope (all your projects):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install sdd-engineering@dev-digest-ai-marketplace
```

Project scope (shared with the team through the repository's `.claude/settings.json`):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project
```

In a session that is already open, run `/reload-plugins` to load it (this also installs missing
dependencies). Check with `claude plugin list`: `sdd-engineering`, `engineering-paved-path`, `research-tools`
and `architecture-review` should all be enabled.

## Quick start

1. Ask for a spec in your own words:

   > Before we build it, write a spec for link expiry in our URL shortener: a user can set an optional
   > expiry date when creating a short link; after that date the link returns 410 Gone instead of
   > redirecting.

   Expected: Claude delegates to `sdd-engineering:spec-creator`, which writes
   `specs/<today>-link-expiry.md` with `Status: Draft`, EARS criteria such as
   `WHEN a visitor opens an expired short link, the system SHALL respond with 410 Gone` (IDs `LE-AC1`, …),
   and a numbered batch of blocking questions. Answer them, then say "approved".
2. Ask for a plan: "Plan the implementation of `specs/<today>-link-expiry.md`, single-agent." Expected:
   `sdd-engineering:implementation-planner` writes `docs/plans/link-expiry.md` with tasks that cite
   `LE-AC*` IDs. Review it and say "approved".
3. Run it: `/sdd-engineering:run-plan docs/plans/link-expiry.md`. Expected: implementer waves, per-wave
   checks, the architecture gate, and `docs/plans/link-expiry.verify.md` with a PASS / REVIEW / FAIL verdict.
4. Optional: `/sdd-engineering:workflow-retro deep` to see what the run cost.

## Verification

After installing from the marketplace (the three dependencies are installed with it), run the smoke case on the
installed copies from a checkout of the marketplace repository:

```bash
node scripts/run-evals.mjs --installed sdd-engineering@dev-digest-ai-marketplace --project <your repo> \
  --tag smoke --runs 1 --allow-tools Write
```

Green means the `spec-smoke` case scores 1.00: a spec file was created under `specs/`, it contains EARS
`WHEN … the system SHALL` criteria with `<PREFIX>-AC<n>` IDs and a priority, it has no implementation code,
and the `spec-creator` agent produced it. `--tag negative` (no `--allow-tools` needed) runs the cases where
nothing from this plugin may fire; green is 1.00 there too. `spec-smoke` and `planner-reads-spec` need the
`Write` grant because the agents write files in the eval workspace.

`claude plugin eval sdd-engineering@dev-digest-ai-marketplace` alone runs in an isolated configuration that does not
load the dependencies on Claude Code 2.1.332: the run records `dependency-unsatisfied`, nothing from this plugin loads,
and the scores mean nothing. Always use the runner, which loads the installed dependencies with the plugin.

In a checkout of the marketplace repository, maintainers run the suite on the working copy with the dependencies
loaded from the same commit (`claude plugin eval <path>` alone loads only the plugin under test, and a plugin whose
dependencies are missing stays disabled):

```bash
node scripts/run-evals.mjs sdd-engineering --runs 1 --ablation none --tag smoke --allow-tools Write
node scripts/run-evals.mjs sdd-engineering --runs 5 --threshold 0.8 --allow-tools Write --report   # before a release; writes evals/REPORT.md
```

## Support

- Owner: AI Engineering
- Backup owner: unassigned
- Report a problem: <https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace/issues/new?labels=sdd-engineering>
  with the Claude Code version (`claude --version`), the plugin version (`claude plugin list`), the request
  you typed and the agent's reply.
