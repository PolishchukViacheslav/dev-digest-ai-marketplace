# Research Tools

A read-only `researcher` agent that finds information and answers in a strict, cited format.

## Use case

You (or another agent) need facts before planning, reviewing or writing: where something is defined, how a
flow works in this repository, what changed and when, or what an official doc says. The researcher works in
any repository, never edits anything, cites a `path:line` or a URL for every claim, and says plainly what it
could not find. Workflow plugins such as `sdd-engineering` call it as `research-tools:researcher`; you can
also ask for it directly.

## Components

| Component | Type | What it does | Why it is in this plugin |
|---|---|---|---|
| `researcher` | Agent (`research-tools:researcher`) | Answers a question in Project mode (repository: `Read`, `Glob`, `Grep`, read-only git), Internet mode (`WebSearch`, `WebFetch`) or both, in fixed Markdown templates; asks up to four clarifying questions when the request is not researchable | Useful on its own and to several workflows, and it needs its own trust decision (read-only, network access), so it is not bundled with write-capable agents |

No skills, hooks or MCP servers.

**Output.** Every answer starts with `## Research result — Project` or `## Research result — Internet`
(both, project first, in mixed mode) and has `Question`, `Mode`, `Confidence`, `Summary`, numbered
`Findings` with a location or source and verbatim evidence, and `Not found / gaps`. Internet answers add
`Conflicts / caveats` and `Sources`. An unclear request gets a `## Clarification needed` block instead.

## Requirements

- Claude Code **2.1.110 or later** (see [COMPATIBILITY.md](COMPATIBILITY.md)).
- `git` on `PATH` for history questions (optional; without it the researcher uses file search only).
- Network access for Internet mode (`WebSearch`, `WebFetch`). Repository questions need no network.
- No secrets.
- Tools: `Read`, `Glob`, `Grep`, `Bash` (read-only commands listed in the agent: `git log`, `git show`,
  `git blame`, `git diff`, `git ls-files`, `git grep`, `ls`, `wc`, `file`, `head`, `tail`,
  `<tool> --version`), `WebSearch`, `WebFetch`. Your permission settings still apply to each call.
- **The read-only limits are instructions, not a sandbox.** The agent has no `Edit` or `Write` tool, but its
  `Bash`, `WebSearch` and `WebFetch` tools are not restricted by the plugin: the command list above and "only
  when the question needs the internet" are enforced by the agent's prompt. For a hard limit, add rules to your
  settings, for example `"deny": ["Bash(curl:*)", "Bash(rm:*)"]` and `"allow": ["Bash(git log:*)", "Bash(git show:*)"]`.

## Installation

Add the marketplace once, then install the plugin for yourself (user scope):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install research-tools@dev-digest-ai-marketplace
```

Or for everyone who works in the current repository (project scope):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install research-tools@dev-digest-ai-marketplace --scope project
```

Installing `sdd-engineering` installs this plugin automatically as a dependency.

## Quick start

In any repository, ask:

```text
Use the researcher to find where the HTTP client's retry policy is configured and what the maximum number of attempts is.
```

Expected activation: Claude dispatches the `research-tools:researcher` subagent (an `Agent` call with
`subagent_type: "research-tools:researcher"`).

Expected result: a `## Research result — Project` answer with `Confidence`, a short summary, each finding
with a `path:line` and a verbatim excerpt (for example the `maxAttempts` constant), and a
`Not found / gaps` section.

## Verification

After installing the plugin, run its smoke case:

```bash
claude plugin eval research-tools@dev-digest-ai-marketplace --no-publish --tag smoke --runs 1
```

Green means the `researcher-reports-missing-config` case scores `1.00`. The eval workspace is empty, so the
case checks the parts that must hold everywhere: the researcher subagent was dispatched, its report uses the
`## Research result — Project` template with a `Not found / gaps` section, and the final answer says the
retry policy was not found without inventing a `file:line`. The negative case (`--tag negative`) must also
score `1.00`: a unit-conversion question is answered without dispatching the researcher.

In a checkout of the marketplace repository, maintainers run the suite on the working copy with the dependencies
loaded from the same commit (`claude plugin eval <path>` alone loads only the plugin under test, and a plugin whose
dependencies are missing stays disabled):

```bash
node scripts/run-evals.mjs research-tools --runs 1 --ablation none --tag smoke
node scripts/run-evals.mjs research-tools --runs 5 --threshold 0.8 --report   # before a release; writes evals/REPORT.md
```

## Support

- Owner: AI Engineering
- Backup owner: unassigned
- Report a problem:
  [open an issue labelled `research-tools`](https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace/issues/new?labels=research-tools)
  with the Claude Code version, the plugin version and the question that misbehaved.
