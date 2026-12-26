# Changelog

All notable changes to the `sdd-engineering` plugin. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the plugin follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
- Situational guidance is loaded on demand from `references/` (`${CLAUDE_PLUGIN_ROOT}/references/…`) instead of
  living in the always-loaded agent prompts: design analysis (only with design sources), follow-up dialogue rounds
  (only when the caller returns with answers), multi-agent plan shaping (only in multi-agent mode). Measured in
  the marketplace's `docs/COST-BASELINE.md`.
- Eval suite: `spec-smoke` (smoke), `spec-asks-when-ambiguous`, `planner-reads-spec`, `negative-unrelated`
  and `retro-only-on-request` (negative).
