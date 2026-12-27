# Engineering Paved Path

Shared technical skills for TypeScript teams, kept in **one canonical copy**. Workflow and review plugins in
this marketplace depend on this plugin instead of shipping their own copies, so a fix to a skill lands once
and reaches every consumer with the next release.

## Use case

You build TypeScript services and React frontends and want Claude to follow the same engineering rules in
every repository: how types, components, tests, API routes, layering, database access, validation and
security are done. Install this plugin on its own to get the skills in everyday sessions, or let
`sdd-engineering` and `architecture-review` pull it in as a dependency.

Every skill is generic: none assumes a particular repository layout. Skills that make layout decisions
(`onion-architecture`, `react-frontend-architecture`, `unit-testing`) first read the repository's own docs
(`CLAUDE.md`, `AGENTS.md`, `ARCHITECTURE.md`, `docs/architecture*`, `docs/adr*`, `.claude/rules/*`) and apply
them over their defaults.

## Components

Twelve skills. Each one is here because at least one agent in this marketplace loads it by its namespaced
name `engineering-paved-path:<skill>`.

| Skill | What it covers | Consumer |
|---|---|---|
| `typescript-expert` | Type-level programming, compiler errors, slow type checks, strict mode, migrations, monorepo tooling | `sdd-engineering:implementer` (core work, and always in a TypeScript codebase), `sdd-engineering:implementation-planner` |
| `react-best-practices` | React anti-pattern catalog: component design, derived state, hooks, memoization, data fetching, accessibility | `sdd-engineering:implementer` (UI tasks) |
| `react-frontend-architecture` | Where frontend code lives: placement, component splitting, naming, TanStack Query factories, client/server boundaries | `sdd-engineering:implementer` (UI tasks), `sdd-engineering:implementation-planner`, `architecture-review:architecture-reviewer` (fallback rules for React code when a repository documents none) |
| `react-testing-library` | React component and hook tests with Vitest and RTL: query priority, userEvent, async patterns, MSW | `sdd-engineering:implementer` (UI and test tasks), `sdd-engineering:run-plan` (UI test tasks) |
| `unit-testing` | Hermetic unit tests: fixed clock, cleanup, mock only I/O boundaries, fake LLM provider, no snapshots of dynamic output, a comment with the expected behaviour before each assertion | `sdd-engineering:implementer` (test tasks), `sdd-engineering:run-plan` (test tasks) |
| `fastify-best-practices` | Fastify routes, plugins, schemas, hooks, errors, logging, testing with `inject` | `sdd-engineering:implementer` (backend tasks) |
| `onion-architecture` | Onion / clean architecture rules R1–R11 for a TypeScript backend: rings, allowed imports, ports, stores, wiring, transactions | `sdd-engineering:implementer` (backend tasks), `sdd-engineering:implementation-planner`, `architecture-review:architecture-reviewer` (fallback rules when a repository documents none) |
| `drizzle-orm-patterns` | Drizzle schemas, queries, relations, transactions and Drizzle Kit migrations | `sdd-engineering:implementer` (backend tasks), `sdd-engineering:implementation-planner` |
| `postgresql-table-design` | PostgreSQL data types, keys, constraints, indexing, partitioning, JSONB | `sdd-engineering:implementer` (backend tasks), `sdd-engineering:implementation-planner` |
| `zod` | Zod schemas, parsing, type inference, error handling, performance | `sdd-engineering:implementer` (backend and core tasks) |
| `security` | OWASP Top 10:2025 review and secure implementation: access control, injection, secrets, uploads, agentic AI risks | `sdd-engineering:implementer` (every task), `sdd-engineering:implementation-planner` |
| `mermaid-diagram` | Mermaid flowcharts, sequence, class, ER, state and Gantt diagrams in Markdown | `sdd-engineering:implementation-planner` (plan diagrams), `sdd-engineering:spec-creator` |

No agents, hooks or MCP servers.

**Not included:**

- **Next.js guidance.** The `next-best-practices` skill (vercel-labs/next-skills) has no licence upstream, so
  it cannot be redistributed here. If you use Next.js, install it from its upstream repository yourself;
  `react-frontend-architecture` refers to it by name and works without it.
- Workflow skills (plan runner, retro, insights) live in `sdd-engineering`; repository-specific rules stay in
  each repository's `CLAUDE.md`.

Five skills are vendored from MIT-licensed upstream repositories, and seven come from an MIT-licensed
in-house harness. Sources, lock hashes, licences and the edits made are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Requirements

- Claude Code **2.1.110 or later** (see [COMPATIBILITY.md](COMPATIBILITY.md)).
- No external tools, network access or secrets. Skills point to the repository's own typecheck, test and
  lint commands when they need to verify something.
- `typescript-expert` ships its upstream helper `scripts/ts_diagnostic.py` (needs `python3`); its SKILL.md
  does not invoke it.
- `drizzle-orm-patterns` declares `allowed-tools: Read, Write, Edit, Bash, Grep, Glob` upstream: while that
  skill is active, those tools run without a permission prompt.

## Installation

Add the marketplace once, then install the plugin for yourself (user scope):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install engineering-paved-path@dev-digest-ai-marketplace
```

Or for everyone who works in the current repository (project scope, written to `.claude/settings.json`):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install engineering-paved-path@dev-digest-ai-marketplace --scope project
```

Installing `sdd-engineering` or `architecture-review` installs this plugin automatically as a dependency.

## Quick start

Open Claude Code in a TypeScript project and ask:

```text
Write unit tests for this function: export const isExpired = (issuedAt: Date, ttlMs: number) => Date.now() - issuedAt.getTime() >= ttlMs;
```

Expected activation: Claude invokes the `engineering-paved-path:unit-testing` skill (visible as a `Skill`
call in the transcript).

Expected result: tests that pin the clock with fake timers and a fixed date in `beforeEach`, restore real
timers in `afterEach`, check both sides of the TTL boundary, and carry a comment with the expected
behaviour above every `expect`.

## Verification

After installing the plugin, run its smoke case:

```bash
claude plugin eval engineering-paved-path@dev-digest-ai-marketplace --no-publish --tag smoke --runs 1
```

Green means the `unit-testing-smoke` case scores `1.00`: the `engineering-paved-path:unit-testing` skill
was invoked and the reply contains fake timers with a fixed system time. The negative case
(`--tag negative`) must also score `1.00`: an unrelated shell question is answered without loading any
skill of this plugin.

In a checkout of the marketplace repository, maintainers run the suite on the working copy with the dependencies
loaded from the same commit (`claude plugin eval <path>` alone loads only the plugin under test, and a plugin whose
dependencies are missing stays disabled):

```bash
node scripts/run-evals.mjs engineering-paved-path --runs 1 --ablation none --tag smoke
node scripts/run-evals.mjs engineering-paved-path --runs 3 --report   # before a release; writes evals/REPORT.md
```

## Support

- Owner: AI Engineering
- Backup owner: unassigned
- Report a problem:
  [open an issue labelled `engineering-paved-path`](https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace/issues/new?labels=engineering-paved-path)
  with the Claude Code version (`claude --version`), the plugin version and the request that misbehaved.
