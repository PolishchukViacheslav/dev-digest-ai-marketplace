# 30-day rollout of the SDD harness

How `sdd-engineering` and its dependencies go from "works for the author" to "managed in the team". The calendar is a
guide; a stage ends when its exit criteria are met, not when its week is over. This file is the living record: owners
update it at every stage change.

- [Owners](#owners)
- [Stages and exit criteria](#stages-and-exit-criteria)
- [Access mode per plugin](#access-mode-per-plugin)
- [What we measure](#what-we-measure)
- [Status log](#status-log)
- [Decision at day 30](#decision-at-day-30)

## Owners

| Role | Who | Responsibility |
|---|---|---|
| Marketplace owner (Platform Engineering) | @PolishchukViacheslav | catalog rules, CI, validator, site, release channels |
| `sdd-engineering` owner | @PolishchukViacheslav | workflow behaviour, evals, releases |
| `engineering-paved-path`, `research-tools`, `architecture-review` owner | @PolishchukViacheslav | skills and agents content |
| Backup owner | unassigned — must be named before GA (exit criterion of stage 2) | |
| Second approval reviewer (another team) | to be named — signs [the approval review](reviews/2026-12-27-approval.md); only then do the plugins become `approved` (SECURITY.md), which GA requires | security checklist in SECURITY.md |
| Beta volunteers | to be named, 3–5 engineers from one or two teams | install, use on real tasks, report |

## Stages and exit criteria

### Days 1–7 — internal verification

The authors build one coherent release and prove it installs and behaves outside their own checkout.

Exit criteria (all required):

- [x] Release `sdd-engineering@1.0.0` and its three dependencies tagged from a CI-green commit.
- [x] Clean install in another existing repository with no local copies of the components
      (see [ROLLBACK-REHEARSAL.md](ROLLBACK-REHEARSAL.md#install)).
- [x] Upgrade tested from a previous release (1.0.0 → 1.1.0), not from the author's checkout.
- [x] Behaviour evals and negative evals green for every release (`plugins/*/evals/REPORT.md`); the workflow ran end
      to end after install; the 1.1.0 behaviour eval passed on the installed copies after the update; the smoke
      eval passed after the rollback to the stable channel.
- [x] Cost baseline recorded ([COST-BASELINE.md](COST-BASELINE.md)).
- [x] README lets a colleague install without chat help; owner, runtimes, permissions, dependencies,
      last-known-good release and the way to report a problem are documented.

### Days 8–14 — opt-in beta

Volunteers install the plugin themselves (`claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope local`)
and use it on real tasks. We collect data, not impressions:

- where installation or activation failed;
- which skills fired when they should not, or did not fire when they should;
- how many workflows finished successfully (spec approved → plan → implemented → verified);
- which permissions raised questions;
- cost per successful workflow;
- time spent fixing the output by hand.

Exit criteria: ≥ 10 real workflows across ≥ 3 people; success rate ≥ 70 %; no open critical defect; every critical
defect fixed and the upgrade test repeated; backup owner named. The beta does not end just because a week passed.

### Days 15–21 — GA for the target team

GA (general availability) means the plugin is available to the whole target team with a support channel. The team
publishes the verified version, a short getting-started guide (the catalog's **Getting started** page) and known
limitations. Project admins may declare the marketplace in the repository's `.claude/settings.json`
(`extraKnownMarketplaces` + `enabledPlugins`); each user still confirms after trusting the repository.

During the first GA week watch: install failures, version drift between users (`claude plugin list --json`), conflicts
with local components of the same name, eval and success-rate trends, cost spikes. Plugins with network access,
credentials or write tools still need their own trust decision; none of the current four needs credentials.

Exit criteria: success rate holds within 10 points of the beta; no unresolved install failure; version drift ≤ one
minor version across the team.

### Days 22–30 — decision after launch

Owners update the docs, remove components nobody used, refine routing (which agents run on which requests), and decide
whether a searchable UI is enough or a read-only Registry MCP (`search_components`, `get_component`, `prepare_install`)
is worth building.

## Access mode per plugin

| Plugin | Today | Next step and its criteria |
|---|---|---|
| sdd-engineering | opt-in (`experimental` until the approval sign-off) | default-on for the target team after GA exit criteria. **Never required**: it is a generative workflow whose behaviour depends on model and context |
| architecture-review | opt-in | default-on for repositories that have architecture docs, after ≥ 30 reviews with a false-positive rate the team accepts |
| research-tools | opt-in | default-on once the beta shows no unwanted activations |
| engineering-paved-path | installed as a dependency | stays a dependency; individual skills may be promoted when a team asks |

Only deterministic guardrails (secret scanning, audit logging, a forbidden command) are candidates for `required`
through managed settings. Every promotion needs: enough runs, an acceptable failure rate, no open critical security
finding, a named owner, and a rollback path that has been rehearsed.

## What we measure

| Metric | Source | Note |
|---|---|---|
| installs and active version per user | `claude plugin list --json` from volunteers; OTel `claude_code.plugin_loaded` (`plugin.version`) where telemetry is on | Claude Code is the source of truth for local installs |
| workflow success rate | spec/plan/verification artifacts in the consumer repositories; `plan-verifier` verdicts | denominator = workflows started |
| cost per successful workflow | OTel `claude_code.api_request` (`cost_usd`, list-price estimate) summed per workflow ÷ successful workflows; reconciled against the provider bill monthly | method in [COST-BASELINE.md](COST-BASELINE.md) |
| incidents and regression cases | issues labelled with the plugin name; new eval cases | every incident becomes an eval case |

## Status log

| Date | Stage | Event | Evidence |
|---|---|---|---|
| 2026-12-27 | 1 | Marketplace published; four plugins released at 1.0.0 from CI-green `eb45020`; stable channel pinned to them; catalog live on GitHub Pages | [RELEASES.md](RELEASES.md), tags `*--v1.0.0`, branch `stable` |
| 2026-12-27 | 1 | Cost baseline: $0.747 per successful workflow; one optimization rejected by the quality gate | [COST-BASELINE.md](COST-BASELINE.md) |
| 2026-12-27 | 1 | Installed in finance-dashboard; spec → plan → run-plan → review gate → verifier → retro ran there | [ROLLBACK-REHEARSAL.md](ROLLBACK-REHEARSAL.md#run-the-workflow) |
| 2026-12-27 | 1 | `sdd-engineering` 1.1.0 released, catalog and plugin updated separately, new behaviour passed its eval; rollback to stable 1.0.0 rehearsed with a green smoke eval; returned to latest | [ROLLBACK-REHEARSAL.md](ROLLBACK-REHEARSAL.md) |
| 2026-12-27 | 1 | `research-tools` 1.0.1 (patch) released to test background auto-update in the consumer project | [ROLLBACK-REHEARSAL.md](ROLLBACK-REHEARSAL.md#auto-update-of-a-patch-release) |
| 2026-12-27 | 1 | Approval security review: four blocking findings fixed in engineering-paved-path 1.0.1, research-tools 1.0.2 and sdd-engineering 1.1.2; six follow-ups open (#6–#11) | [reviews/2026-12-27-approval.md](reviews/2026-12-27-approval.md) |
| 2026-12-27 | 1 | Patch releases tagged from CI-green `f1b2c26`; consumer updated (catalog, then each plugin) and its smoke eval on the installed copies scored 1.00 over 3 runs; stable channel promoted to engineering-paved-path 1.0.1, research-tools 1.0.2, architecture-review 1.0.1, sdd-engineering 1.1.2 | [RELEASES.md](RELEASES.md#channels-latest-and-stable), branch `stable` |
| 2026-12-27 | 1 | Status back to `experimental` in status-only patches (engineering-paved-path 1.0.2, research-tools 1.0.3, architecture-review 1.0.2; the sdd-engineering patch is held because its release eval fails in the current environment, see RELEASES.md): the second approval reviewer from another team has not signed, and SECURITY.md requires that before `approved` | [reviews/2026-12-27-approval.md](reviews/2026-12-27-approval.md) |

## Decision at day 30

To be filled at the end of stage 4: owners; criteria met per stage; actual usage and success rate; cost per successful
workflow; incidents and regression cases; decision — **expand**, **keep opt-in**, **rework** or **retire** — with the
reason.
