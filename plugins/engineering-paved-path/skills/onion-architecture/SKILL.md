---
name: onion-architecture
description: Onion / clean architecture rules for a TypeScript backend (Node.js, Fastify or Express, an ORM such as Drizzle or Prisma, Zod) — which ring a file belongs to, which imports are allowed, and where routes, services (use cases), ports, repositories, mappers, adapters, background jobs and transactions go. Reads the repository's own architecture docs first and applies them over these defaults. Use when creating or changing a backend module, endpoint, service, repository, port, adapter or job; when moving logic between those files; when a layering lint or dependency rule fails; and when reviewing backend code or a PR for layering, coupling or dependency direction. Invoke it before writing such code, not after.
---

# Onion Architecture — TypeScript backend

All source dependencies point **inward**. The core (domain + use cases) never knows about the HTTP
framework, the ORM, the database driver, SDKs or the dependency-injection container; those live in outer
rings and plug into **ports the core owns**. What this buys: use cases run in plain unit tests with
in-memory fakes (no database, no network), adapters swap without touching the core, and shared contracts
stay reusable by other packages.

## When to use

- "Add an endpoint that lets a user archive a project — where should each piece go?"
- "Review this backend diff for layering problems."
- "Our service imports the ORM directly. How do I move that behind a port?"
- "Check the dependency direction of the billing module and propose a migration order."

## Step 0 — read the repository's own rules first

This skill is the default. The repository's documented architecture wins wherever it says something
different. Before writing or reviewing code, look for (in this order) and read what exists:

1. `CLAUDE.md` / `AGENTS.md` at the root and in the backend package
2. `ARCHITECTURE.md`, `docs/architecture*`, `docs/adr*` (architecture decision records)
3. `.claude/rules/*` and other path-scoped agent rules
4. Enforcement configs: `.dependency-cruiser.*`, `eslint-plugin-boundaries` / `import/no-restricted-paths`
   settings in the ESLint config, `tsconfig` path aliases that encode layers

Build a short layer map from them: ring → folders or file patterns → allowed imports. If the docs name
other rings, other file names or a different composition root, use theirs and keep only the rules below
that they don't contradict. If no architecture docs exist, say so in your answer and apply the defaults
below as stated.

## Rules — stable IDs, cite them in reviews and findings

| ID | Rule (why) | Sev |
|---|---|---|
| **R1** | **Domain is pure.** Domain files (`domain.ts`/`domain/`, `constants.ts`, `helpers.ts`) import no framework, ORM, driver, adapter, I/O, container or outer-ring file. *Business rules must be testable and reusable without infrastructure.* | MUST |
| **R2** | **Routes are thin.** A route handler = validate input → resolve request context → ONE service call → status code and reply. No ORM calls, no repositories, no business branching. *HTTP is a delivery detail; logic in a route can't be reused by jobs or tested without the framework.* | MUST |
| **R3** | **Services depend on ports.** A service takes a narrow `deps` object of interfaces in its constructor — not the container, not a concrete repository or adapter, no ORM or framework types. *Visible dependencies; fakes in tests.* | MUST |
| **R4** | **Persistence only in infrastructure.** The ORM and driver are imported only by repositories / stores and mappers. Stores **return domain or contract types, never raw ORM rows** (`$inferSelect`, Prisma model payloads). *The database is an outer detail; rows leaking inward couple every ring to the schema.* | MUST |
| **R5** | **Transactions:** the use case decides the boundary through a `UnitOfWork` port; infrastructure opens the transaction and hands in transaction-bound stores. Inside a transaction every query goes through those stores, never the outer connection. | SHOULD |
| **R6** | **Parse at the edge.** Input is validated (for example with Zod) in the route schema and as the first line of every job or message handler (`Schema.parse(payload)`, never `payload as T`). Inner rings receive typed values and don't re-validate. | MUST |
| **R7** | **Outside world behind ports.** HTTP APIs, LLMs, git, the file system, queues and clocks go through interfaces owned by the core (a shared adapters module or a module's `ports.ts`). Adapters never import feature modules; configuration is passed in through constructors. | MUST |
| **R8** | **Modules meet at their public surface:** another module's `index.ts` / `types.ts` / `ports.ts`, or a dedicated shared-kernel folder. *Internals stay free to change.* | MUST |
| **R9** | Platform / framework glue never imports feature modules — only the **composition root** (the container or app factory) may. | MUST |
| **R10** | Shared contracts used by other packages stay portable: no server internals, no framework or ORM imports. | MUST |
| **R11** | **Test by ring:** domain → pure unit tests; service → in-memory fake ports, no database; store → integration tests on a real database. | SHOULD |

**Pragmatism.** Not every module needs every ring: onion pays off for long-lived, behaviour-rich code. A
small CRUD module may have no `domain.ts` and a one-interface `ports.ts`. What never bends is the
**direction** of imports (R1–R4, R7–R10).

## Rings → files (defaults; the repository's docs override them)

| Ring | Typical files in `modules/<name>/` | Elsewhere | May import |
|---|---|---|---|
| Domain | `domain.ts` or `domain/`, `constants.ts`, `helpers.ts` | shared error types, shared contracts (shared kernel) | domain, shared kernel, the validation library |
| Ports | `ports.ts`, `types.ts` | a shared adapters-interfaces module | domain |
| Application | `service.ts`, `*.service.ts`, `application/` | pure platform utilities | domain, ports |
| Driven infrastructure | `repository.ts`, `repository/`, `*.repo.ts`, `mapper.ts`, `infrastructure/` | `adapters/*`, `db/*`, job runner, event bus | inner rings + drivers/SDKs |
| Driving | `routes.ts`, controllers, job/message handlers | request-context helpers | wiring, contracts, shared kernel |
| Composition root | `wiring.ts` | the container, the app factory, the module registry | anything |

Flat files by role are the default; sub-folders (`domain/`, `application/`, `infrastructure/`) are fine
for big modules. A file whose name gives no role (`run-executor.ts`, `pipeline/**`) still obeys R4; give it
a role-named home when you touch it.

## Where does it go?

- Rule, invariant, calculation, parsing of a value — no I/O → **domain**.
- "Load → decide → persist → enqueue" orchestration, transaction boundary → **service**.
- A query or ORM call → method on a store in **repository.ts**, declared as an interface in **ports.ts**.
- Row ↔ DTO conversion → **mapper.ts**, used only by the store.
- Status codes, request schema, reply shape → **routes.ts**.
- Third-party API / LLM / git / file-system call → **adapter behind a port**: interface in the core, a
  concrete class outside, a fake for tests, registered in the composition root.
- Building a service with its concrete stores → **wiring.ts** (`createXService(container)`).
- Needed by two modules → a shared-kernel folder (server-only) or the shared contracts package (also used
  by other packages).
- Background job → handler registered through a `JobQueue` port; its first line parses the payload (R6).

## Workflow

**Writing or changing backend code**
1. Do Step 0, then name the ring of every file you will touch. If a file already mixes rings, split it
   instead of adding to the mix.
2. Build inside-out: domain → ports → service → store/mapper → wiring → routes.
3. Take the shapes from [examples.md](examples.md) (canonical module, transactions, tests, bad → good pairs).
4. Run the repository's own checks: its dependency rule check if one exists (for example
   `npx depcruise <paths> --config <its config>`), its typecheck, and unit tests for the service with fake
   ports. If the repository has no dependency check, say that the direction was checked by reading imports.

**A layering check failed on an edit.** Fix the direction — move the code to its ring or put a port in
between. Do not add the edge to a known-violations baseline, do not route around the rule through a
re-export, do not loosen the rule config. If the rule looks genuinely wrong for the case, stop and ask.

**Touching a legacy file.** Baselines usually match per import edge, so a file already in one can grow worse
unnoticed. Don't add more of the same; move what you touch to its ring ([migration.md](migration.md) has
the recipe).

**Reviewing a diff or PR.** Do Step 0, run the repository's dependency check on the changed paths if it has
one, then read the changed files for the review-only rules (R4 return types, R5, R6, R11). Report each
finding as `R<n> · <severity> · file:line — problem — fix`, quoting the offending import or statement.
Severity: an inner ring importing an outer ring, the framework or the ORM (R1, R4 imports, R7, R9, R10) →
CRITICAL; other MUST violations (R2, R3, R6, R8, R4 return types) → HIGH; SHOULD violations (R5, R11) →
MEDIUM; pragmatism remarks and borderline cases → LOW. A rule from the repository's docs keeps the
severity those docs give it.

**Auditing a module** ("check the layering of X"). Same as reviewing, over the whole module; group the
findings by rule ID and propose steps in the order from [migration.md](migration.md).

## Enforcement — the skill explains, tools enforce

A rule with zero exceptions belongs in a tool. Where the repository has none, suggest one instead of
relying on review alone:

- **dependency-cruiser** — `forbidden` rules with `from`/`to` path patterns cover R1–R4 and R7–R10; a
  `--ignore-known` baseline lets legacy edges pass while new ones fail.
- **eslint-plugin-boundaries** or `import/no-restricted-paths` — the same zones inside ESLint.
- A post-edit hook or CI job that runs the check on changed files.

## Neighbouring skills — use them, don't duplicate them

`engineering-paved-path:fastify-best-practices` (mechanics inside routes) ·
`engineering-paved-path:drizzle-orm-patterns` (query and transaction API inside stores) ·
`engineering-paved-path:zod` (edge schemas, R6) · `engineering-paved-path:postgresql-table-design`
(schema design) · `engineering-paved-path:unit-testing` (service tests with fake ports, R11).

## Files in this skill

- [examples.md](examples.md) — read when writing a module, service or store or fixing a layering error:
  canonical module shape, transactions, tests by ring, bad → good pairs.
- [migration.md](migration.md) — read when touching a legacy file or planning a layering refactor:
  order, step-by-step recipe, pitfalls.
- [references.md](references.md) — the sources behind each rule. For humans and deep dives; do not fetch
  them during normal work.
