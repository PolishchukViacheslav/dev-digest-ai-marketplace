# Compatibility

## Checked on

| Client | Version | Result |
|---|---|---|
| Claude Code CLI (macOS) | 2.1.332 | `claude plugin validate` passes; smoke and negative evals pass |

## Minimum version

**Claude Code 2.1.110.** `plugin.json` declares `engineering-paved-path` with the SemVer range `^1.0.0`, and
version-constrained dependencies need Claude Code 2.1.110 or later. The manifest states the same range in
`engines.claude-code`.

## Unsupported fields and degraded behaviour

- `engines` is enforced from Claude Code 2.1.323; versions 2.1.110–2.1.322 ignore it, so the minimum above is
  documented, not checked at load time there.
- Without `engineering-paved-path` (dependency disabled or removed) the plugin does not load. If the agent
  runs in a client that cannot load the fallback skill, a repository with no architecture docs gets
  `Gate: NOT RUN` instead of a review; repositories with docs are unaffected.
- `model: sonnet` in the agent frontmatter is a default; callers may override it per call.
- `claude plugin eval` (used for the evals in `evals/`) needs Claude Code 2.1.269 or later.

## Last known good

| Version | Date | Notes |
|---|---|---|
| 1.0.0 | 2026-12-27 | First release. Roll back to this version if a later release misbehaves (roll back `engineering-paved-path` only to a `1.x` release). |
| 1.0.1 | 2026-12-27 | Verification instructions that load the dependencies. Pinned by the stable channel. |
| 1.0.2 | 2026-12-27 | Status `experimental` until the approval sign-off; release command follows the release gate. Current. |
