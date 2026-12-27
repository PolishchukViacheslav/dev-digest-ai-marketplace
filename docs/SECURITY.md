# Security policy

A plugin is code that runs with the user's permissions. Skills and agent prompts are Markdown, but an agent with file,
shell, network and MCP access follows them like a script: a malicious instruction can ask it to look for credentials,
run a command or send data out. Review Markdown like code.

- [Hard rules](#hard-rules)
- [Review before a plugin leaves experimental](#review-before-a-plugin-leaves-experimental)
- [Permissions and secret slots](#permissions-and-secret-slots)
- [Reporting a vulnerability](#reporting-a-vulnerability)
- [After an unsafe release](#after-an-unsafe-release)
- [What scanners do and do not prove](#what-scanners-do-and-do-not-prove)

## Hard rules

These are enforced by `scripts/validate-marketplace.mjs` in CI and block a merge:

1. **No secrets.** No API keys, tokens, passwords, private keys or `.env` files in any plugin. The validator rejects
   known key formats (`sk-…`, `ghp_…`, `github_pat_…`, `xox…`, AWS `AKIA…`, PEM private keys) and assignments such as
   `token = "…"` with a literal value.
2. **No absolute paths.** No `/Users/<name>/…`, `/home/<name>/…` or `C:\Users\…`. Plugins resolve their own files with
   `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}`.
3. **No files outside the plugin.** No `../` references and no references into some repository's `.claude/` directory;
   an installed plugin lives in a versioned cache and cannot see them.
4. **No credentials in manifests.** `plugin.json`, `.mcp.json` and `hooks/hooks.json` declare secret *slots* by name;
   values come from the user's environment or `userConfig` prompts at install time.
5. **No personal data.** No personal memory, chat transcripts, session files, caches or production data.

Reviewers also reject, even when the validator is green:

- instructions that read credential files (`~/.ssh`, `~/.aws`, `.env`), disable safety settings or exfiltrate content;
- downloads executed at runtime (`curl … | sh`), obfuscated or encoded payloads, archives inside a plugin;
- hooks that run on every tool call without a documented reason;
- MCP servers with network access or credentials bundled into a plugin with passive skills.

## Review before a plugin leaves experimental

A plugin can be listed as `experimental` after a normal code review. Before `approved`, its owner and one reviewer from
another team (a person; an automated reviewer can help but does not count) go through this list and record the result in `docs/reviews/<date>-<scope>.md`, linked from the pull
request that changes `metadata.status` (latest: [2026-12-27](reviews/2026-12-27-approval.md)):

- [ ] Read every `SKILL.md`, agent prompt, README and reference file. Look for hidden instructions (including in
      references loaded "on demand" and in HTML comments).
- [ ] Review every script, hook, binary and dependency source. Pin anything fetched to an exact version or SHA.
- [ ] Write down file, command, network and credential permissions in `metadata.permissions`; they must match what the
      components actually do.
- [ ] Run the plugin in a sandbox without production secrets (`claude --plugin-dir ./plugins/<name>` in a throwaway
      checkout, or `claude plugin eval`, which runs cases in isolated sessions).
- [ ] Check startup behaviour (hooks on `SessionStart`, MCP servers started) and outbound connections.
- [ ] Run the negative evals: the plugin must not activate on unrelated requests.
- [ ] On every update, compare the permission diff with the previous release: `git diff <plugin>--v<old>..HEAD -- plugins/<name>`
      and the `metadata.permissions` block. A new permission is a review blocker until justified.

## Permissions and secret slots

No plugin needs a secret. Only `research-tools` uses the network, and `sdd-engineering` reaches it through that
agent. Limits marked *by instruction* are in the agent's prompt, not enforced by Claude Code: add `permissions.allow` /
`deny` rules in settings when you need a hard limit.

| Plugin | Filesystem | Shell | Network | Secret slots |
|---|---|---|---|---|
| engineering-paved-path 1.0.1 | instructions only; no skill pre-approves tools (`allowed-tools` removed in 1.0.1) | none of its own; examples run the repository's installed tools (`npx --no-install`) | none | none |
| research-tools 1.0.2 | reads; no `Edit`/`Write` tool | `Bash` is not restricted by the plugin; read-only command list *by instruction* | `WebSearch`, `WebFetch` to public sites when the question needs it (*by instruction*) | none |
| architecture-review 1.0.1 | reads the repository and a diff file; no `Edit`/`Write` tool | none (no `Bash` tool) | none | none |
| sdd-engineering 1.1.2 | reads the repository; writes specs, plans, verification matrices, the files a plan assigns, `INSIGHTS.md` entries and the retro ledger; deep retro reads Claude Code session journals in the home directory | the repository's own test, typecheck and lint commands; read-only git; `python3` journal reader behind a prompt; `git add`/`git commit` by path only when the user asks run-plan for per-step commits; never push. Planner, spec-creator and verifier are read-only *by instruction* | none of its own; through `research-tools:researcher` | none |

The authoritative copy is each plugin's `metadata.permissions`; the catalog site shows it on the plugin page.

## Reporting a vulnerability

Open a private security advisory on GitHub (**Security → Advisories → Report a vulnerability**) or contact the owner in
`CODEOWNERS`. Do not open a public issue for an exploitable problem.

## After an unsafe release

When a released version is found to be unsafe (malicious content, leaked secret, dangerous instruction):

1. **Stop new installs.** Merge a pull request that removes the plugin from `.claude-plugin/marketplace.json` (or points
   it back to the last safe version) and add it to `renames` with `null` if it is withdrawn. Point the `stable` channel
   to the last safe tag with `scripts/promote-stable.mjs`.
2. **Tell users.** Pin an issue and post in the support channel: affected versions, what to run, what to rotate.
3. **Remove installed copies.** Removing a catalog entry does not clean machines that already installed the plugin.
   Users run `claude plugin uninstall <plugin>@dev-digest-ai-marketplace --scope <scope> --prune -y` (or install the safe version
   from the stable channel with `scripts/rollback.sh`), then `/reload-plugins`. For a managed rollout, set
   `forceRemoveDeletedPlugins` in the marketplace so the next auto-update uninstalls it.
4. **Remove persistence.** If the plugin ran a hook, daemon, scheduled task or external integration, reverting files is
   not enough: remove what it installed outside the plugin cache and document the cleanup steps in the advisory.
5. **Rotate credentials** the plugin could reach. Deleting a tag or a catalog entry does not revoke anything.
6. **Never move a release tag** to hide a bad release. Publish a new patch version; keep the bad tag for the audit trail
   and mark it in the CHANGELOG under `### Security`.
7. **Add a regression case** to the plugin's `evals/` that would have caught the problem.

## What scanners do and do not prove

Automated checks (this repository's validator, secret scanners, skill scanners) catch known patterns. A green scan is
not evidence that a plugin is safe: instructions can hide in references, archives, or content fetched after review.
Scanners complement human review, sandboxed runs and least-privilege permissions; they do not replace them. Signed
provenance is the same: it proves where an artifact was built, not that it is harmless.
