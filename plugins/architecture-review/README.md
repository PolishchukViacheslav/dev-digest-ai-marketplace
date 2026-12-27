# Architecture Review

A read-only `architecture-reviewer` agent that checks a change against **your repository's own** documented
structural rules and returns a PASS/FAIL gate.

## Use case

Before merging, you want an independent check that a change respects the architecture the repository
documents: layering and dependency direction, module boundaries, where data access and I/O may live, the
composition root, shared contracts. The reviewer reads the repository's architecture docs first, builds a
layer map from them, and reports only violations of those rules, each with `file:line` evidence. It never
edits code, so findings stay findings. `sdd-engineering` runs it after implementation; you can run it on any
diff or folder yourself.

## Components

| Component | Type | What it does | Why it is in this plugin |
|---|---|---|---|
| `architecture-reviewer` | Agent (`architecture-review:architecture-reviewer`) | Builds the layer map from repository docs, audits the given files or diff, groups violations as CRITICAL / HIGH / MEDIUM / LOW and ends with `Gate: PASS`, `FAIL` or `NOT RUN` | A review needs its own trust decision (read-only) and has more than one consumer, so it ships apart from the write-capable workflow agents |

Dependency: `engineering-paved-path` (`^1.0.0`). Its `onion-architecture` and `react-frontend-architecture`
skills are the fallback rules, loaded only when the repository documents no structural rules at all. The
rules themselves live in that plugin; this agent never copies them.

**Where the rules come from, in order:** `CLAUDE.md` / `AGENTS.md` (root and nearest to each file),
`ARCHITECTURE.md`, `docs/architecture*`, ADRs (`docs/adr*`, `adr/`, `docs/decisions/`), `.claude/rules/*`,
enforcement configs (dependency-cruiser `forbidden` rules, `eslint-plugin-boundaries`,
`import/no-restricted-paths`, Nx module boundaries, layer path aliases), and rules quoted by the caller. With
none of these, the reviewer says `Rules source: fallback` and applies
`engineering-paved-path:onion-architecture` (backend) or `engineering-paved-path:react-frontend-architecture`
(React). If the fallback skill is not available either, it returns `Gate: NOT RUN` instead of inventing rules.

**Output.** A Markdown report: rules source, layer map, audited files, findings grouped under `CRITICAL`,
`HIGH`, `MEDIUM`, `LOW` (location `path:line`, rule with its source, verbatim evidence, one-sentence
recommendation), `Not verified`, `Out of scope`, a count table and the gate line. PASS means zero CRITICAL and
zero HIGH findings.

## Requirements

- Claude Code **2.1.110 or later**, needed for the version-constrained dependency on `engineering-paved-path`
  (see [COMPATIBILITY.md](COMPATIBILITY.md)).
- The `engineering-paved-path` plugin from this marketplace (installed automatically with this plugin).
- No external tools, network access or secrets. The agent's tools are `Read`, `Glob`, `Grep` and `Skill`
  (`Skill` only loads the fallback rules). It has no shell, so pass it the changed files or a saved diff,
  for example `git diff main... > .git/review.diff`.

## Installation

Add the marketplace once, then install the plugin for yourself (user scope):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install architecture-review@dev-digest-ai-marketplace
```

Or for everyone who works in the current repository (project scope):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install architecture-review@dev-digest-ai-marketplace --scope project
```

Both commands also install `engineering-paved-path` if it is missing.

## Quick start

In a repository with an `ARCHITECTURE.md` (or any of the docs listed above), save your change and ask:

```text
git diff main... > .git/review.diff
```

```text
Run the architecture reviewer on .git/review.diff and tell me the verdict.
```

Expected activation: Claude dispatches the `architecture-review:architecture-reviewer` subagent (an `Agent`
call with `subagent_type: "architecture-review:architecture-reviewer"`).

Expected result: the report names the docs it used, lists the audited files, groups each violation under
its severity with `path:line`, the rule and its source, and ends with `**Gate: PASS**` or `**Gate: FAIL**`.

## Verification

After installing the plugin (its dependency `engineering-paved-path` is installed with it), run its smoke case on the
installed copies from a checkout of the marketplace repository:

```bash
node scripts/run-evals.mjs --installed architecture-review@dev-digest-ai-marketplace --project <your repo> \
  --tag smoke --runs 1
```

`claude plugin eval architecture-review@dev-digest-ai-marketplace` alone runs in an isolated configuration that does
not load the dependency on Claude Code 2.1.332, so the plugin stays disabled there and the case scores 0.

Green means the `reviewer-flags-domain-import` case scores `1.00`: the reviewer subagent was dispatched,
and the answer reports `FAIL` with a `file:line` location for a domain file that imports the database
client. The negative case (`--tag negative`) must also score `1.00`: a git question is answered without
dispatching the reviewer.

In a checkout of the marketplace repository, maintainers run the suite on the working copy with the dependencies
loaded from the same commit (`claude plugin eval <path>` alone loads only the plugin under test, and a plugin whose
dependencies are missing stays disabled):

```bash
node scripts/run-evals.mjs architecture-review --runs 1 --ablation none --tag smoke
node scripts/run-evals.mjs architecture-review --runs 5 --threshold 0.8 --report   # before a release; writes evals/REPORT.md
```

## Support

- Owner: AI Engineering
- Backup owner: unassigned
- Report a problem:
  [open an issue labelled `architecture-review`](https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace/issues/new?labels=architecture-review)
  with the Claude Code version, the plugin version, the docs the reviewer used and the finding you disagree
  with.
