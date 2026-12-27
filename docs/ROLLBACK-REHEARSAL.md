# Install, update and rollback rehearsal

A recorded run of the whole consumer lifecycle in another existing repository —
[`PolishchukViacheslav/finance-dashboard`](https://github.com/PolishchukViacheslav/finance-dashboard) (TanStack Start,
React 19, Vite, Biome; lint and build commands, no test runner, no components of this marketplace; a short
`CLAUDE.md` with its conventions was added as the first commit of the same pull request, before any plugin was
installed) — on 2026-12-27 with Claude Code 2.1.332. Every command below is the documented CLI; outputs are
quoted from the run (local paths shortened to `~`). The consumer-side changes are in finance-dashboard's pull
request [finance-dashboard#1](https://github.com/PolishchukViacheslav/finance-dashboard/pull/1).

- [Telemetry used as evidence](#telemetry-used-as-evidence)
- [Install](#install)
- [Run the workflow](#run-the-workflow)
- [Update the catalog, then the plugin](#update-the-catalog-then-the-plugin)
- [The new behaviour of 1.1.0](#the-new-behaviour-of-110)
- [Roll back to the stable channel](#roll-back-to-the-stable-channel)
- [Return to latest](#return-to-latest)
- [Auto-update of a patch release](#auto-update-of-a-patch-release)
- [Findings](#findings)

## Telemetry used as evidence

Every session exported OpenTelemetry to a local receiver (`scripts/otel-capture.mjs listen`, variables from
`scripts/otel-capture.mjs env`, including `OTEL_LOG_TOOL_DETAILS=1` so third-party plugin names and versions are not
redacted). `claude_code.plugin_loaded` names each loaded plugin with `plugin.version`; `claude_code.api_request`
attributes every model call to its agent and skill.

## Install

The repository had no `.claude/` directory and no local SDD agents or skills.

```text
$ claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace --scope project
✔ Successfully added marketplace: dev-digest-ai-marketplace (declared in project settings)
$ claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project
✔ Successfully installed plugin: sdd-engineering@dev-digest-ai-marketplace (scope: project)
  (+ 3 dependencies: engineering-paved-path, research-tools, architecture-review)
```

`claude plugin list --json` (marketplace plugins only):

| id | version | enabled |
|---|---|---|
| sdd-engineering@dev-digest-ai-marketplace | 1.0.0 | true |
| engineering-paved-path@dev-digest-ai-marketplace | 1.0.0-eb45020ae6c5 | true |
| research-tools@dev-digest-ai-marketplace | 1.0.0-eb45020ae6c5 | true |
| architecture-review@dev-digest-ai-marketplace | 1.0.0-eb45020ae6c5 | true |

No entry reports `dependency-unsatisfied`, `range-conflict` or `no-matching-tag`; the dependencies resolved from the
release tags (the `-eb45020ae6c5` suffix is the tagged commit). The command wrote `.claude/settings.json` with
`extraKnownMarketplaces` and `enabledPlugins`, committed in the consumer's pull request.

## Run the workflow

New headless sessions in the consumer repository (`claude -p`, Sonnet 5.5):

| Session | What ran | Plugins loaded (telemetry) | Components seen in telemetry | Cost (`total_cost_usd` of the session result) |
|---|---|---|---|---|
| A | request → spec (approved in the session: the request told the agent to treat the decisions as approved; there is no separate owner record) | all four at 1.0.0 | `sdd-engineering:spec-creator`, `research-tools:researcher` (delegated discovery), `sdd-engineering:implementation-planner` | $3.72 |
| A2 | spec → plan (single-agent) | all four at 1.0.0 | `sdd-engineering:implementation-planner`, `research-tools:researcher`; `engineering-paved-path:*` skills loaded by namespace | $2.40 |
| B | `/sdd-engineering:run-plan docs/plans/products-search.md --single` | all four at 1.0.0 | `sdd-engineering:implementer` ×4, `architecture-review:architecture-reviewer`, `sdd-engineering:plan-verifier`, skill `sdd-engineering:run-plan` | $1.28 |
| C | `/sdd-engineering:workflow-retro …` (manual) | all four at 1.0.0 | skill `sdd-engineering:workflow-retro` | $0.26 |

Results in the consumer repository:

- `specs/2026-12-27-products-search.md` (PS-AC1–PS-AC23) and `docs/plans/products-search.md` in the documented
  default locations; the project's own `CLAUDE.md` rules (Biome, file routes, the generated route tree) were followed,
  not overridden.
- run-plan: 4/4 tasks, `npm run build` and `npm run lint` green after every wave, `UNVERIFIED: no test command found`
  reported honestly for unit tests, architecture gate **PASS** (0 findings), plan-verifier matrix saved next to the plan.
- plan-verifier verdict (re-run in a separate session): **INCOMPLETE — 10 verified, 0 failed, 13 cannot-verify**; the
  13 rows need a browser or a screen reader, which a headless session does not have. The browser rows were then run
  in headless Chrome (input events, every network request, 320 px and 1280 px): **22 verified, 0 failed, 1
  cannot-verify** (PS-AC20, P2, spoken output with a screen reader). Both results are in finance-dashboard's
  `docs/plans/products-search.verify.md`.
- workflow-retro wrote `docs/retros/ledger.md`, reading the session journals with the plugin's bundled
  `scripts/analyze_journals.py` through `${CLAUDE_SKILL_DIR}` — the supporting script works from the plugin cache.

## Update the catalog, then the plugin

`sdd-engineering@1.1.0` was released (tag `sdd-engineering--v1.1.0` at `4cafeff`). The two updates are separate:

```text
$ claude plugin marketplace update dev-digest-ai-marketplace
✔ Successfully updated marketplace: dev-digest-ai-marketplace
# claude plugin list --json → sdd-engineering@dev-digest-ai-marketplace still 1.0.0

$ claude plugin update sdd-engineering@dev-digest-ai-marketplace --scope project
✔ Plugin "sdd-engineering" updated from 1.0.0 to 1.1.0 for scope project (~/…/finance-dashboard). Restart to apply changes.
# claude plugin list --json → sdd-engineering 1.1.0, dependencies unchanged at 1.0.0, no dependency errors
```

A new session then reported, through telemetry:

```text
telemetry plugin_loaded: sdd-engineering@dev-digest-ai-marketplace version 1.1.0
telemetry plugin_loaded: engineering-paved-path@dev-digest-ai-marketplace version 1.0.0
telemetry plugin_loaded: research-tools@dev-digest-ai-marketplace version 1.0.0
telemetry plugin_loaded: architecture-review@dev-digest-ai-marketplace version 1.0.0
```

The same session listed the available subagents: `sdd-engineering:spec-creator`, `:implementation-planner`,
`:implementer`, `:plan-verifier`, `research-tools:researcher`, `architecture-review:architecture-reviewer`.

## The new behaviour of 1.1.0

The eval case `spec-covers-every-requirement` (four mandatory requirements; each must be a mandatory row mapped to an
acceptance criterion, or the spec is not finished) on the **installed** copies (plugin + dependencies from the
plugin cache):

```text
$ node scripts/run-evals.mjs --installed sdd-engineering@dev-digest-ai-marketplace \
    --tag requirement-coverage --runs 2 --ablation with-without --allow-tools Write
installed copies: sdd-engineering (1.1.0), engineering-paved-path (1.0.0), research-tools (1.0.0), architecture-review (1.0.0)
spec-covers-every-requirement        score 1.00  Δ +1.00
```

Δ compares with **no plugin**, not with the previous release. The comparison with 1.0.0 is a separate run of the same
case on a copy of the 1.0.0 plugins (dependencies loaded the same way, 2 runs): **0.17** — the spec-creator ran, but
1.0.0 writes no `Requirement coverage` table, so the four coverage graders (which read the table's rows) and the
table grader fail. 1.1.0 scores 1.00 on both runs. The update changes exactly this: every mandatory requirement is
mapped to an acceptance criterion in a table a reviewer can check.

## Roll back to the stable channel

At the time of this rehearsal the stable channel (`#stable`, marketplace `dev-digest-ai-marketplace-stable`) pinned
all four plugins to their 1.0.0 tags and commit `eb45020`. Since the approval review it pins the security-fixed versions
([RELEASES.md](RELEASES.md#channels-latest-and-stable)). `scripts/rollback.sh --scope project` printed and ran:

```text
$ claude plugin uninstall sdd-engineering@dev-digest-ai-marketplace --scope project --prune -y
✔ Successfully uninstalled plugin: sdd-engineering (scope: project)
Removed 3 auto-installed plugins: engineering-paved-path, research-tools, architecture-review
$ claude plugin marketplace remove dev-digest-ai-marketplace --scope project
✔ Successfully removed marketplace: dev-digest-ai-marketplace (from project settings)
$ claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace#stable --scope project
✔ Successfully added marketplace: dev-digest-ai-marketplace-stable (declared in project settings)
$ claude plugin marketplace update dev-digest-ai-marketplace-stable
✔ Successfully updated marketplace: dev-digest-ai-marketplace-stable
$ claude plugin install sdd-engineering@dev-digest-ai-marketplace-stable --scope project
✔ Successfully installed plugin: sdd-engineering@dev-digest-ai-marketplace-stable (scope: project)
  (+ 3 dependencies: engineering-paved-path, research-tools, architecture-review)
```

`claude plugin list --json`: `sdd-engineering@dev-digest-ai-marketplace-stable` **1.0.0** and its three dependencies at
1.0.0, all enabled, no dependency errors. No plugin data directory exists for these plugins
(`~/.claude/plugins/data/<plugin>-<marketplace>`; they keep no state), before or after; specs, plans and the retro
ledger in the repository were untouched. (The script printed `data: 0` because `claude plugin list --json` reports no
size; `rollback.sh` now measures the folder and prints `none` when it does not exist.)

A new session (the equivalent of `/reload-plugins`) loaded:

```text
telemetry plugin_loaded: sdd-engineering@dev-digest-ai-marketplace-stable version 1.0.0
telemetry plugin_loaded: engineering-paved-path@dev-digest-ai-marketplace-stable version 1.0.0
telemetry plugin_loaded: research-tools@dev-digest-ai-marketplace-stable version 1.0.0
telemetry plugin_loaded: architecture-review@dev-digest-ai-marketplace-stable version 1.0.0
```

Smoke eval on the installed stable copies:

```text
$ node scripts/run-evals.mjs --installed sdd-engineering@dev-digest-ai-marketplace-stable --tag smoke --runs 1 --ablation none --allow-tools Write
installed copies: sdd-engineering (1.0.0), engineering-paved-path (1.0.0), research-tools (1.0.0), architecture-review (1.0.0)
spec-smoke                           score 1.00
```

No external state needed recovery: none of the four plugins ships a hook, daemon or MCP server.

## Return to latest

`scripts/rollback.sh --to-latest --scope project` ran the reverse sequence (uninstall from stable with `--prune`,
remove the stable marketplace, add the latest, install). `claude plugin list --json`: `sdd-engineering` 1.1.0 with its
dependencies, no errors. The consumer's pull request ends on the latest channel with auto-update on (next section).

## Auto-update of a patch release

Background auto-update is off for third-party marketplaces by default. The consumer turned it on in its shared
project settings — the only file that changes is `.claude/settings.json`:

```json
"extraKnownMarketplaces": {
  "dev-digest-ai-marketplace": {
    "source": { "source": "github", "repo": "PolishchukViacheslav/dev-digest-ai-marketplace" },
    "autoUpdate": true
  }
}
```

(Per user, the same toggle lives in `/plugin` → **Marketplaces** and writes `autoUpdate` to
`~/.claude/plugins/known_marketplaces.json`; for a fleet, an admin sets it in managed settings.)

Then `research-tools` 1.0.1 was released (a patch: researcher reports end with a release footer; tag
`research-tools--v1.0.1` at `ce7c1be`). Nobody ran an update command. One **interactive** session was opened in the
consumer repository (auto-update runs only there, after the first message and a random delay of up to ten minutes),
and a watcher polled `claude plugin list --json` every 20 s:

```text
before session: research-tools@dev-digest-ai-marketplace 1.0.0-eb45020ae6c5
14:52:41 first message sent in the interactive session
14:52:59 research-tools 1.0.0-eb45020ae6c5
…        (unchanged every 20 s)
15:01:57 research-tools 1.0.0-eb45020ae6c5
15:02:18 research-tools 1.0.1-ce7c1bec8b18   lastUpdated 2026-12-27T13:02:13Z
```

The patch reached the project on its own about 9.5 minutes after the first message, inside the documented window, and
the next session loads it. `sdd-engineering`'s `^1.0.0` range accepts it, so nothing else changed.

## Findings

- `claude plugin eval <path>` and `claude plugin eval <plugin>@<marketplace>` on Claude Code 2.1.332 run in an
  isolated configuration that does **not** load the plugin's dependencies; a plugin that declares any stays disabled
  and its cases score 0 without an error. `scripts/run-evals.mjs` (repository copies) and
  `scripts/run-evals.mjs --installed` (the consumer's cache copies) load the dependencies from the same source.
- In `claude -p`, a subagent the main session sends to the background can be cut off when the main session ends;
  set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` or ask for a foreground run when a headless session must wait for it.
- The `github-pages` environment allowed only `main`; deployments triggered by release tags were rejected until a
  `*--v*` tag rule was added to its deployment policy (see `docs/RELEASES.md`).
