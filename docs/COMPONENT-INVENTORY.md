# Component inventory

The first release was extracted from the harness of [DevDigest](https://github.com/PolishchukViacheslav/dev-digest),
a local-first AI pull-request reviewer whose `.claude/` directory grew a spec-driven workflow, specialised agents,
skills, hooks, an MCP server and evals. This inventory sorts every component into one of four groups and records why it
is (or is not) in a plugin. It is the answer to "why is this file here, who owns it, and why does it ship with the rest".

| Group | Meaning | Where it goes |
|---|---|---|
| **Reusable** | works in any repository after an editorial pass | a plugin in this marketplace |
| **Project-specific** | encodes one product's paths, modules or rules | stays in the product repository |
| **Optional integration** | needs network access, credentials or a running service | its own opt-in plugin later, never bundled with passive skills |
| **Local leftover** | personal or machine state | never leaves the author's machine |

## Reusable → packaged

| Source component | Plugin | Consumer scenario | Why it ships with the rest of its plugin |
|---|---|---|---|
| `agents/spec-creator.md` | sdd-engineering | turn a request into an approved spec with EARS acceptance criteria | first step of the workflow; its output format is what the planner reads |
| `agents/implementation-planner.md` | sdd-engineering | turn an approved spec into a phased plan with AC → task coverage | consumes the spec format, produces the plan format run-plan executes |
| `agents/implementer.md` | sdd-engineering | implement one task of a plan and self-verify | dispatched by run-plan with the plan's task format |
| `agents/plan-verifier.md` | sdd-engineering | prove every acceptance criterion is implemented, tested and committed | reads the spec and plan formats; final gate |
| `skills/run-plan` | sdd-engineering | execute an approved plan task by task, with the review gate | orchestrates the four agents above |
| `skills/workflow-retro` (+ `scripts/analyze_journals.py`) | sdd-engineering | manual retrospective of a finished multi-agent run (cost, parallelism, duplication) | reads the journals the workflow produces; only on request |
| `skills/engineering-insights` (generalized) | sdd-engineering | append non-obvious findings to the nearest `INSIGHTS.md` after a task | closes the workflow loop; no longer lists product modules |
| `agents/researcher.md` | research-tools | read-only research in a codebase or on the web | used by the workflow for delegated discovery, useful on its own → own plugin |
| `agents/architecture-reviewer.md` (generalized) | architecture-review | audit a diff against the repository's own architecture docs | the workflow's review gate, useful on its own → own plugin |
| `skills/typescript-expert` (vendored) | engineering-paved-path | TypeScript types, build and tooling questions | one canonical copy for every agent |
| `skills/react-best-practices` | engineering-paved-path | React components and hooks | " |
| `skills/react-frontend-architecture` | engineering-paved-path | where React/Next.js code belongs | " |
| `skills/react-testing-library` | engineering-paved-path | component tests | " |
| `skills/unit-testing` (generalized) | engineering-paved-path | hermetic unit tests | " |
| `skills/fastify-best-practices` (vendored) | engineering-paved-path | Fastify APIs | " |
| `skills/onion-architecture` (generalized) | engineering-paved-path | backend layering; fallback rules for architecture-reviewer | " |
| `skills/drizzle-orm-patterns` (vendored) | engineering-paved-path | Drizzle schemas and queries | " |
| `skills/postgresql-table-design` (vendored) | engineering-paved-path | PostgreSQL schema design | " |
| `skills/zod` (vendored) | engineering-paved-path | runtime validation | " |
| `skills/security` | engineering-paved-path | OWASP checks while implementing | " |
| `skills/mermaid-diagram` | engineering-paved-path | diagrams in specs and plans | " |

Each plugin's README lists its components with their consumer; third-party sources and licences are in
`plugins/engineering-paved-path/THIRD_PARTY_NOTICES.md`.

## Reusable → not in the first release

| Source component | Why not yet |
|---|---|
| `agents/security-reviewer.md`, `agents/brainstorm.md` | reusable, but not needed by the SDD workflow; candidates for a future review pack with their own owner |
| `skills/next-best-practices` | the upstream repository has no licence, so it cannot be redistributed; users install it from upstream |
| `agents/doc-writer.md` | knows the product's documentation layout; needs a generalization pass first |

## Project-specific → stays in DevDigest

| Source component | Why |
|---|---|
| `CLAUDE.md` files, `INSIGHTS.md` files | product instructions and findings |
| `specs/`, `docs/plans/`, `docs/retros/` | one product's features |
| `skills/pr-self-review`, `agents/pr-review-*` | a pre-commit gate wired to the product's packages and dependency-cruiser config |
| `agents/test-writer.md` | knows the product's test layout; its generic rules moved into `engineering-paved-path:unit-testing` |
| `hooks/onion-arch-check.sh`, `rules/onion-architecture.md`, `settings.json` hook wiring | enforce the product's own module boundaries |
| `commands/db-change.md`, `commands/sync-shared.md`, `commands/spec.md` | product workflows (DB migrations, a vendored contract copy) |
| `skills-lock.json` | the product's record of vendored skills (its hashes are copied into the notices file) |
| `evals/` harness package | evaluates the product's harness; plugins carry their own `claude plugin eval` cases |

## Optional integrations → not packaged

| Source component | Why |
|---|---|
| `.mcp.json` + `mcp-server/` (product MCP server) | needs the product's local API and a GitHub token; a passive workflow must not start it. `spec-creator`'s `mcp__…` tools were removed in the plugin |
| GitHub / OpenRouter access in the product | credentials; a plugin may declare secret slots, never values |

## Local leftovers → never shipped

Personal memory (`~/.claude/projects/*/memory`), `settings.local.json`, session journals, `.claude/worktrees/`, caches,
price caches written by `workflow-retro`, experiments and anything with an absolute path. `scripts/validate-marketplace.mjs`
rejects absolute paths, secrets and environment files in `plugins/`.
