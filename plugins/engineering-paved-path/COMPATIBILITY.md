# Compatibility

## Checked on

| Client | Version | Result |
|---|---|---|
| Claude Code CLI (macOS) | 2.1.332 | `claude plugin validate` passes; smoke and negative evals pass |

## Minimum version

**Claude Code 2.1.110.** This plugin declares no dependencies itself, but the plugins that depend on it
(`sdd-engineering`, `architecture-review`) declare it with a SemVer range (`^1.0.0`), and version-constrained
dependencies need Claude Code 2.1.110 or later. The manifest states the same range in
`engines.claude-code`.

## Unsupported fields and degraded behaviour

- `engines` is enforced from Claude Code 2.1.323. Versions 2.1.110–2.1.322 ignore it, so the minimum above is
  a documented requirement there, not a load-time check. Versions up to 2.1.75 reject the manifest because
  of the `engines` key.
- Skills are plain Markdown and load in any client that reads Claude Code plugins. No skill declares
  `allowed-tools` (since 1.0.1), so every client asks for permission as usual.
- `claude plugin eval` (used for the evals in `evals/`) needs Claude Code 2.1.269 or later.

## Last known good

| Version | Date | Notes |
|---|---|---|
| 1.0.0 | 2026-12-27 | First release. Roll back to this version if a later release misbehaves. |
| 1.0.1 | 2026-12-27 | No skill pre-approves tools; `npx --no-install` in examples. Pinned by the stable channel. |
| 1.0.2 | 2026-12-27 | Status `experimental` until the approval sign-off. Current. |
