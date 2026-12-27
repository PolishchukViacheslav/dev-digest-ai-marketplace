# Changelog

All notable changes to the `sdd-engineering` plugin. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the plugin follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.3] - 2026-12-27

### Changed

- `metadata.status` is `experimental` until the second reviewer from another team signs the approval review
  (`docs/reviews/2026-12-27-approval.md`), as `docs/SECURITY.md` requires before `approved`. Earlier releases were
  listed as `approved` before that review existed. No change to prompts, tools or behaviour.
- README: network access goes through `research-tools:researcher` (it said "none"); dependency tree names 1.1.3.
- COMPATIBILITY: plugin evals on 2.1.332 load no dependencies for a path or an installed target; use `scripts/run-evals.mjs`.

### Release status

- Not tagged yet: the release eval passed 4 of 6 cases (`spec-smoke` 0.50, `planner-reads-spec` 0.75), and the
  released 1.1.2 scores the same on `spec-smoke` in today's environment. See `docs/RELEASES.md` (stable channel) and
  follow-up 12 in the approval review.

## [1.1.2] - 2026-12-27

### Security

- `workflow-retro` no longer pre-approves `Bash(python3 *analyze_journals.py*)` (the wildcard also matched other
  python3 command lines); deep mode asks for permission before it runs the journal reader.
- `metadata.permissions` names what the plugin really does: journal reads in the home directory (deep retro),
  `git add`/`git commit` only on request, network only through `research-tools:researcher`, and which agents are
  read-only by instruction rather than by tool list.

### Fixed

- The README dependency tree named 1.0.0.

## [1.1.1] - 2026-12-27

### Fixed

- `Verification` now runs the smoke case on the installed copies with `scripts/run-evals.mjs --installed`; `claude plugin eval <plugin>@<marketplace>` alone does not load the dependencies on Claude Code 2.1.332. Documentation only; no change to agents or skills.

## [1.1.0] - 2026-12-27

### Added

- `spec-creator` does not finish a spec while any mandatory requirement of the request has no acceptance
  criterion. The spec template gains a `Requirement coverage` table (requirement → mandatory → AC-IDs); a mandatory
  row without an AC-ID keeps the spec `Draft` with a blocking marker, and the reply states
  `<n>/<n> mandatory requirements covered`. Backward compatible: existing specs and plans keep working.
- Eval case `spec-covers-every-requirement` (tag `requirement-coverage`).

## [1.0.0] - 2026-12-27

### Added

- Agents `spec-creator`, `implementation-planner`, `implementer` and `plan-verifier`: the spec → plan →
  implementation → verification workflow with EARS acceptance criteria and stable AC-IDs traced end to end.
- Skill `run-plan` (manual): implementer waves on disjoint owned paths, per-wave checks with the
  repository's own commands, the `architecture-review:architecture-reviewer` gate with at most two fix rounds,
  and the `plan-verifier` matrix saved next to the plan.
- Skill `workflow-retro` (manual, explicit request only) with `scripts/analyze_journals.py`, a read-only
  python3 reader of Claude Code session journals; appends one row per retro to `docs/retros/ledger.md`.
- Skill `engineering-insights`: append-only findings in the nearest `INSIGHTS.md`, usually nothing.
- Spec-creator ambiguity gate: a request without a clear actor, trigger and outcome gets clarifying questions
  and no file.
- Repository discovery instead of fixed paths: spec and plan locations, packages and verification commands
  come from the repository's `CLAUDE.md` / `AGENTS.md` / README / manifests, with documented defaults
  (`specs/`, `docs/plans/`, `docs/retros/ledger.md`).
- `UNVERIFIED: no test command found` reporting in the planner, implementer, `run-plan` and plan-verifier
  when a repository has no test command; no agent invents one.
- Dependencies on `engineering-paved-path`, `research-tools` and `architecture-review` (`^1.0.0`).
- Eval suite: `spec-smoke` (smoke), `spec-asks-when-ambiguous`, `planner-reads-spec`, `negative-unrelated`
  and `retro-only-on-request` (negative).
