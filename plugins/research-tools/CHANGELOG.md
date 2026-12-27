# Changelog

All notable changes to this plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[Semantic Versioning](https://semver.org/).

## [1.0.3] - 2026-12-27

### Changed

- `metadata.status` is `experimental` until the second reviewer from another team signs the approval review
  (`docs/reviews/2026-12-27-approval.md`), as `docs/SECURITY.md` requires before `approved`. Earlier releases were
  listed as `approved` before that review existed. No change to prompts, tools or behaviour.
- The report footer names 1.0.3.

## [1.0.2] - 2026-12-27

### Security

- `metadata.permissions` and the README now say that the read-only shell list and the internet-only-when-needed
  rule are enforced by the agent's instructions, not by the plugin, and show settings rules for a hard limit.
  No change to the agent's tools or behaviour; the report footer names 1.0.2.

## [1.0.1] - 2026-12-27

### Fixed

- Researcher reports did not say which release produced them; every report now ends with the footer
  `— research-tools:researcher · research-tools 1.0.1`. No change to inputs, tools or the report template.

## [1.0.0] - 2026-12-27

### Added

- `researcher` agent: read-only research in the current repository (code, docs, config, git history) and on
  the public internet, with fixed output templates, a citation for every claim and a clarification step for
  requests that cannot be researched as asked.
- Explicit list of the read-only shell commands the agent may run.
- Eval suite: `researcher-reports-missing-config` (positive, tag `smoke`) and
  `ignores-unit-conversion-question` (negative, tag `negative`).
