# Changelog

All notable changes to this plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[Semantic Versioning](https://semver.org/).

## [1.0.2] - 2026-12-27

### Changed

- `metadata.status` is `experimental` until the second reviewer from another team signs the approval review
  (`docs/reviews/2026-12-27-approval.md`), as `docs/SECURITY.md` requires before `approved`. Earlier releases were
  listed as `approved` before that review existed. No change to prompts, tools or behaviour.

## [1.0.1] - 2026-12-27

### Security

- `drizzle-orm-patterns` no longer declares `allowed-tools: Read, Write, Edit, Bash, Grep, Glob`; edits and shell
  commands while it is active go through the normal permission prompts.
- `typescript-expert` examples use `npx --no-install`, so a missing tool fails instead of downloading a package.
- Removed the unused upstream helper `typescript-expert/scripts/ts_diagnostic.py`.
- `metadata.permissions` describes the new behaviour.

## [1.0.0] - 2026-12-27

### Added

- Twelve shared skills: `typescript-expert`, `react-best-practices`, `react-frontend-architecture`,
  `react-testing-library`, `unit-testing`, `fastify-best-practices`, `onion-architecture`,
  `drizzle-orm-patterns`, `postgresql-table-design`, `zod`, `security`, `mermaid-diagram`.
- A `## When to use` section with example requests in every skill.
- `THIRD_PARTY_NOTICES.md` with the upstream source, lock hash and licence of every skill.
- Eval suite: `unit-testing-smoke` (positive, tag `smoke`) and `ignores-unrelated-shell-question`
  (negative, tag `negative`).

### Changed

- `onion-architecture` is generic onion / clean-architecture guidance for a TypeScript backend: it reads the
  repository's own architecture docs first and applies them over rules R1–R11.
- `unit-testing` is generic hermetic unit-test guidance for Vitest or Jest, with no repository paths.
- `react-frontend-architecture`, `react-best-practices` and `security` no longer name repository-specific
  paths or packages.
