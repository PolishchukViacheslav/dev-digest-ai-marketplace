# Changelog

All notable changes to this plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[Semantic Versioning](https://semver.org/).

## [1.0.2] - 2026-12-27

### Changed

- `metadata.status` is `experimental` until the second reviewer from another team signs the approval review
  (`docs/reviews/2026-12-27-approval.md`), as `docs/SECURITY.md` requires before `approved`. Earlier releases were
  listed as `approved` before that review existed. No change to prompts, tools or behaviour.
- README release command and the last-known-good table follow the release gate (5 runs, mean ≥ 0.8).

## [1.0.1] - 2026-12-27

### Fixed

- `Verification` now runs the smoke case on the installed copies with `scripts/run-evals.mjs --installed`; `claude plugin eval <plugin>@<marketplace>` alone does not load the dependency on Claude Code 2.1.332.

## [1.0.0] - 2026-12-27

### Added

- `architecture-reviewer` agent: read-only review of a diff, a folder or a file list against the current
  repository's documented structural rules (CLAUDE.md / AGENTS.md, ARCHITECTURE.md, docs/architecture*,
  ADRs, .claude/rules/*, dependency-cruiser and ESLint boundary configs, rules quoted by the caller).
- Fallback to `engineering-paved-path:onion-architecture` (backend) and
  `engineering-paved-path:react-frontend-architecture` (React) only when the repository documents no
  structural rules.
- Findings grouped as CRITICAL / HIGH / MEDIUM / LOW with `file:line` evidence, and a PASS / FAIL / NOT RUN
  gate.
- Dependency on `engineering-paved-path` `^1.0.0`.
- Eval suite: `reviewer-flags-domain-import` (positive, tag `smoke`) and `ignores-git-question`
  (negative, tag `negative`).
