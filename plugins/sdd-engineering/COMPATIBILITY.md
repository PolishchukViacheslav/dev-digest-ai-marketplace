# Compatibility

## Checked on

| Client | Version | Result |
|---|---|---|
| Claude Code CLI (macOS) | 2.1.332 | `claude plugin validate` and the eval suite (see `evals/`) |

## Minimum version

**Claude Code 2.1.110.** The manifest declares `dependencies` with SemVer ranges (`^1.0.0`), which Claude Code
resolves only from 2.1.110. On older versions install `engineering-paved-path`, `research-tools` and
`architecture-review` by hand first.

| Feature used | Needs | On older clients |
|---|---|---|
| Version-constrained `dependencies` | 2.1.110 | ranges are not resolved; install the three dependencies manually |
| `engines` field in `plugin.json` | read from 2.1.323 | 2.1.76–2.1.322 strip the unknown field with a validate warning and load the plugin; 2.0.15–2.1.75 reject the manifest (below the minimum anyway) |
| Plugin agents namespaced as `sdd-engineering:<agent>` | plugin agents | see "Clients without plugin agents" |
| `disable-model-invocation` on `run-plan` and `workflow-retro` | skills frontmatter | without it a client could start them automatically; both are meant to be manual |
| `${CLAUDE_SKILL_DIR}` in `workflow-retro` | skills | `deep` mode cannot find its script; in-context mode still works |
| `claude plugin eval` (maintainers only) | 2.1.269 | evals cannot run; the plugin itself works |
| Dependencies during `claude plugin eval` (maintainers only) | not on 2.1.332 (the only version checked) | neither a path target nor an installed `<plugin>@<marketplace>` target loads the dependencies, so the plugin stays disabled and every case scores 0; run `node scripts/run-evals.mjs` from the marketplace repository, which evaluates a copy with the dependencies nested (`--installed` for the copies a project installed) |

## External tools

- `python3` 3.8 or later, standard library only, for `workflow-retro` in `deep` mode. Without it, the retro
  runs in in-context mode and says so.
- `git` for `run-plan` (git state per wave, the review diff) and `plan-verifier` (commits per AC).
- The repository's own test toolchain. When no test command is found, the workflow reports
  `UNVERIFIED: no test command found` instead of claiming success.

## Degraded behaviour

- **Dependency missing or disabled.** Without `research-tools`, `spec-creator` and `implementation-planner`
  research in their own context (slower, larger context). Without `architecture-review`, `run-plan` reports
  `Architecture review: NOT RUN` and goes on to the verifier. Without `engineering-paved-path`, the planner
  and implementer work without the paved-path skills; plans then name no `Skills to use`.
- **Clients without plugin agents** (for example a client that loads only skills). The four agents are not
  available, so neither delegation nor `run-plan` works. The three skills still load:
  `engineering-insights` works fully, `workflow-retro` works, `run-plan` refuses because it cannot dispatch
  `sdd-engineering:implementer`. Use Claude Code CLI, desktop or IDE extensions for the full workflow.
- **Plugin agents ignore** `permissionMode`, `hooks`, `mcpServers` and `initialPrompt`; these agents set none
  of them. Their `tools` lists are the only enforced boundary; "writes only the spec/plan file" and
  "read-only Bash" are enforced by the prompts.

## Last known good

| Version | Date | Notes |
|---|---|---|
| 1.0.0 | 2026-12-27 | First release. Roll back by pinning the tag `sdd-engineering--v1.0.0`. |
| 1.1.2 | 2026-12-27 | Requirement coverage rule (1.1.0), dependency-loading eval instructions (1.1.1), narrowed `workflow-retro` tools and honest permissions metadata (1.1.2). Pinned by the stable channel. |
| 1.1.3 | 2026-12-27 | Status `experimental` until the approval sign-off; README and COMPATIBILITY corrections. Current. |
