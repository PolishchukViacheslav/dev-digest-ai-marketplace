# Compatibility

## Checked on

| Client | Version | Result |
|---|---|---|
| Claude Code CLI (macOS) | 2.1.332 | `claude plugin validate` passes; smoke and negative evals pass |

## Minimum version

**Claude Code 2.1.110.** The plugin has no dependencies of its own, but `sdd-engineering` depends on it with a
SemVer range (`^1.0.0`), and version-constrained dependencies need Claude Code 2.1.110 or later. The
manifest states the same range in `engines.claude-code`.

## Unsupported fields and degraded behaviour

- `engines` is enforced from Claude Code 2.1.323; versions 2.1.110–2.1.322 ignore it, so the minimum above is
  documented, not checked at load time there.
- `model: sonnet` in the agent frontmatter is a default. A caller can override it per call, and clients
  without that model alias fall back to the session model.
- Without network access (or with `WebSearch` / `WebFetch` denied), Internet mode returns the template with
  `Confidence: Low` and lists the blocked lookups under `Not found / gaps`. Project mode is unaffected.
- `claude plugin eval` (used for the evals in `evals/`) needs Claude Code 2.1.269 or later.

## Last known good

| Version | Date | Notes |
|---|---|---|
| 1.0.0 | 2026-12-27 | First release. Roll back to this version if a later release misbehaves. |
| 1.0.1 | 2026-12-27 | Report footer with the release. |
| 1.0.2 | 2026-12-27 | Permissions metadata states that the limits are prompt-enforced. Pinned by the stable channel. |
| 1.0.3 | 2026-12-27 | Status `experimental` until the approval sign-off. Current. |
