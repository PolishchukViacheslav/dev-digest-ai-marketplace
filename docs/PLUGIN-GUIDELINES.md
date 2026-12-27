# Plugin guidelines

How a plugin in this marketplace is laid out, described, versioned and tested. `scripts/validate-marketplace.mjs`
enforces the rules marked **(checked)**; CI runs it on every pull request. Reviewers enforce the rest.

- [Boundary: what goes into one plugin](#boundary-what-goes-into-one-plugin)
- [Directory layout](#directory-layout)
- [Manifest (`plugin.json`)](#manifest-pluginjson)
- [Components](#components)
- [Paths and files at runtime](#paths-and-files-at-runtime)
- [Dependencies](#dependencies)
- [Documentation files](#documentation-files)
- [Evals](#evals)
- [Versions and status](#versions-and-status)

## Boundary: what goes into one plugin

Start from a finished workflow, not from a file type. A plugin answers one question, for example "how do we take a
feature from request to verified implementation" (`sdd-engineering`).

Components belong in the same plugin when they have:

- one audience;
- similar permissions (read-only agents do not ship with a write-capable MCP server);
- one owner;
- a reason to change together (a fix in one usually needs a release of the others).

When a component is useful on its own, has another consumer, or needs a different trust decision, it becomes its own
plugin and the workflow **depends** on it. That is why `researcher` (research-tools) and `architecture-reviewer`
(architecture-review) are separate plugins and the technical skills live once in `engineering-paved-path`.

Never package:

- secrets, API keys, OAuth tokens, `.env` files **(checked)**;
- personal memory, chat history, session files, caches;
- absolute paths such as `/Users/<name>/…` or `C:\Users\…` **(checked)**;
- local experiments and the spec or plan of one feature;
- product-specific rules. Rules that only make sense in one repository stay in that repository's `CLAUDE.md`.

## Directory layout

```text
plugins/<plugin-name>/
├── .claude-plugin/
│   └── plugin.json          # manifest (checked)
├── skills/
│   └── <skill-name>/
│       ├── SKILL.md         # frontmatter: name, description
│       ├── references/      # loaded on demand, linked from SKILL.md
│       └── scripts/         # run through ${CLAUDE_SKILL_DIR}
├── agents/
│   └── <agent-name>.md      # frontmatter: name, description, tools (model optional)
├── hooks/hooks.json         # only when the plugin really ships a hook
├── .mcp.json                # only when the plugin really ships an MCP server (no credentials)
├── evals/                   # claude plugin eval cases (checked: at least one positive and one negative case)
│   ├── <case>/prompt.md
│   ├── <case>/graders/*.md
│   └── REPORT.md            # last release's eval summary (written by scripts/eval-report.mjs)
├── README.md                # (checked: required sections)
├── CHANGELOG.md             # (checked: an entry for the manifest version)
└── COMPATIBILITY.md         # (checked)
```

Directory names are kebab-case. The plugin directory name equals the manifest `name` and the marketplace entry name
**(checked)**.

## Manifest (`plugin.json`)

`plugin.json` is the source of truth for the plugin's version and composition. The marketplace entry only says where the
plugin lives plus catalog `category` and `tags`. Do not repeat `version` or component lists in the marketplace entry
**(checked)**: Claude Code silently prefers `plugin.json` and `claude plugin validate` reports the mismatch.

```json
{
  "$schema": "https://json.schemastore.org/claude-code-plugin-manifest.json",
  "name": "sdd-engineering",
  "displayName": "SDD Engineering",
  "version": "1.0.0",
  "description": "One sentence: what the plugin does and for whom.",
  "author": { "name": "AI Engineering", "url": "https://github.com/PolishchukViacheslav" },
  "homepage": "https://polishchukviacheslav.github.io/dev-digest-ai-marketplace/#/plugin/sdd-engineering",
  "repository": "https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace",
  "license": "MIT",
  "keywords": ["sdd", "specification", "planning"],
  "engines": { "claude-code": ">=2.1.110" },
  "dependencies": [
    { "name": "engineering-paved-path", "version": "^1.0.0" }
  ],
  "metadata": {
    "owner": "AI Engineering",
    "backupOwner": "unassigned",
    "support": "https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace/issues/new?labels=sdd-engineering",
    "status": "experimental",
    "permissions": {
      "filesystem": "reads the repository; writes specs/, docs/plans/ and the files a plan assigns",
      "shell": "runs the repository's own test, typecheck and lint commands",
      "network": "none",
      "secrets": []
    }
  }
}
```

Required fields **(checked)**: `name`, `version` (SemVer `MAJOR.MINOR.PATCH`), `description`, `author.name`, `license`,
`keywords`, and the `metadata` keys `owner`, `support`, `status`, `permissions`.

- `metadata` is free-form for Claude Code (it does not read it). The catalog site and the validator read it.
- `metadata.status` is one of `experimental`, `approved`, `default-on`, `required`, `deprecated`. A deprecated plugin
  also sets `metadata.deprecation: { "since": "<date>", "supportedUntil": "<date>", "replacement": "<plugin>" }`.
- `metadata.permissions.secrets` lists **secret slots** by name (for example `"GITHUB_TOKEN: read-only PAT"`), never
  values. The README explains how a user provides each slot.
- Names never start with `claude-`, `anthropic-` or `cc-plugin-` (reserved by Claude Code).

## Components

**Skills** — `skills/<name>/SKILL.md` with YAML frontmatter `name` (equals the directory name) and `description`
(what it does and when to use it, in the words a user would type). Keep the body short and move long material to
`references/*.md`, linked from the body so the agent loads it only when needed. Every skill has:

- a `# Title` and at least one `##` section;
- a `## When to use` section with 2–5 example requests (the catalog shows them as trigger examples).

**Agents** — `agents/<name>.md` with frontmatter `name`, `description` and an explicit `tools` list. Read-only agents
list read tools only (`Read, Grep, Glob`, plus `Bash` only when the body says which read-only commands it runs).
Every agent body states its role, its inputs, what it writes (or "nothing"), and its output format.

**Namespaces.** Claude Code exposes plugin components as `<plugin>:<component>`. Inside this marketplace, refer to a
component of another plugin by its full name **(checked for known dependency names)**:

- skills: `engineering-paved-path:typescript-expert`, `engineering-paved-path:unit-testing`;
- agents: `research-tools:researcher`, `architecture-review:architecture-reviewer`;
- own components where a field expects a plugin-scoped reference: `sdd-engineering:implementer`.

**One source of instructions.** A rule lives in exactly one place. An agent prompt points to the skill that holds the
procedure instead of copying it; a plugin never repeats a rule that belongs to the user's `CLAUDE.md`.

**Hooks and MCP servers** are executable code. They need a documented event, command and side effects (hooks) or tools,
authorization and data access (MCP) in the README, and a security review before the plugin leaves `experimental`
(see [SECURITY.md](SECURITY.md)). An MCP server that needs credentials or network access ships in its own opt-in plugin,
never bundled with passive skills.

## Hooks and MCP servers

A plugin that ships hooks (`hooks/hooks.json` or `hooks` in `plugin.json`) or MCP servers (`.mcp.json` or
`mcpServers` in `plugin.json`) declares each of them in `metadata.permissions` **(checked)**. The catalog shows the
declaration on the component page next to what it reads from the config (event, matcher and command of a hook;
transport, command or URL of a server).

```json
"permissions": {
  "hooks": [
    { "event": "PreToolUse", "matcher": "Bash", "sideEffects": "reads the proposed command and blocks it when it matches the deny list; writes nothing, sends nothing" }
  ],
  "mcp": [
    { "server": "tickets", "auth": "TICKETS_TOKEN environment variable (read-only API token)", "dataAccessed": "reads titles, descriptions and comments of the tickets in one project; writes nothing", "tools": ["search_tickets", "get_ticket"] }
  ]
}
```

- `hooks[]`: `event` is an event the plugin hooks; `matcher` is optional and copied exactly from the hook config (an
  entry without it covers every matcher of the event); `sideEffects` says what the hook changes, blocks or sends, or
  `none`.
- `mcp[]`: `server` is the key in the MCP config; `auth` is `none`, the environment variable names, or `OAuth …`;
  `dataAccessed` says what data the server reads and writes; `tools` is optional.
- List `tools` when you know them. Claude Code discovers MCP tools only at runtime, so without the list the catalog
  says "discovered at runtime".
- The validator fails on a hook handler or MCP server without an entry, on an empty `sideEffects`, `auth` or
  `dataAccessed`, and on an entry that names an event, matcher or server the plugin does not have.
- Name secret slots here (and in `permissions.secrets`), never their values.

## Paths and files at runtime

Claude Code copies an installed plugin into a versioned cache. Consequences:

- Never reference a file outside the plugin directory (`../shared-utils`, `.claude/skills/...` of some repository)
  **(checked: no `../` and no `.claude/skills/` paths in component files)**.
- Files at the plugin root: `${CLAUDE_PLUGIN_ROOT}/…`.
- Scripts inside a skill: `${CLAUDE_SKILL_DIR}/scripts/…`, for example
  `python3 "${CLAUDE_SKILL_DIR}/scripts/analyze_journals.py"`.
- Both locations change on every update, so never store state there. Write output into the user's repository at a
  documented path, or into the user's home directory under a documented name.
- No repository-specific paths. Where a component needs to know the user's layout (where specs live, which test command
  to run), it takes that as an explicit input, discovers it from the repository's own docs, or uses a documented default
  and says so. It also documents what happens when the thing is missing (for example: no test command found → the
  implementer reports `UNVERIFIED: no test command found` instead of claiming success).

## Dependencies

- Declare plugin dependencies in `plugin.json` `dependencies` with a SemVer range, normally `^<major>.0.0`.
  Version ranges need Claude Code 2.1.110 or later.
- Dependencies resolve inside this marketplace against git tags `<plugin-name>--v<version>`
  (see [RELEASES.md](RELEASES.md)). Release a dependency before the plugin that needs its new version.
- Every dependency must be a plugin of this marketplace **(checked)**; cross-marketplace dependencies need an
  `allowCrossMarketplaceDependenciesOn` decision recorded in a pull request.
- No cycles **(checked)**.
- The current graph is in [DEPENDENCY-GRAPH.md](DEPENDENCY-GRAPH.md).

## Documentation files

**README.md** — written for a colleague who installs the plugin without asking the author **(checked headings)**:

1. `## Use case` — the job the plugin does and for whom.
2. `## Components` — every skill, agent, hook and MCP server with one line each, and why it is in this plugin.
3. `## Requirements` — Claude Code version, external tools (python3, git…), network access, secret slots.
4. `## Installation` — exact commands for user and project scope.
5. `## Quick start` — one real request, the expected activation, the expected result.
6. `## Verification` — the smoke eval command and what "green" means.
7. `## Support` — owner, backup owner, where to report a problem.

**CHANGELOG.md** — [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format, newest first. Every release has
`## [x.y.z] - YYYY-MM-DD` with `Added`, `Changed`, `Fixed`, `Deprecated`, `Removed` or `Breaking` subsections as needed
**(checked: an entry exists for the manifest version)**.

**COMPATIBILITY.md** — the clients and versions the plugin was checked on, the minimum Claude Code version and the
feature that sets it, unsupported fields or degraded behaviour per client, and the last-known-good release for
rollback.

## Evals

Behaviour is tested with [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals.md). Each plugin has at
least **(checked)**:

- one **positive** case: a realistic request the plugin must handle, graded on the result and on the steps
  (`tool_used` for the expected skill or agent);
- one **negative** case: an unrelated request where the plugin must not activate (`tool_used` with `min: 0`, `max: 0`,
  `arm: both`);
- tags: `smoke` on the cheapest positive case (used after install, update and rollback), `negative` on negative cases.

Run before every release, from the repository root:

```bash
node scripts/run-evals.mjs <plugin> --runs 5 --threshold 0.8 --report   # release gate; add --allow-tools Write for cases that write files
```

`claude plugin eval <path>` on its own loads only the plugin under test; a plugin whose dependencies are missing is
disabled and its cases silently test nothing. `scripts/run-evals.mjs` evaluates a scratch copy with the plugin's
transitive dependencies (same commit) loaded, then `scripts/eval-report.mjs` turns the result into `evals/REPORT.md`,
which CI requires for a new version, the release script checks, and the catalog shows as "last eval". Users check
an installed plugin with `claude plugin eval <plugin>@dev-digest-ai-marketplace --tag smoke`.

## Versions and status

Versions follow SemVer (details in [RELEASES.md](RELEASES.md)):

- **patch** — behaviour fix, same contract;
- **minor** — new backward-compatible capability;
- **major** — changed inputs or outputs, a new required dependency, or a changed workflow.

Any change to a prompt, skill or agent is a behaviour change: bump the version **(checked against the base branch)** and
run the evals. Without a bump, users keep their cached copy forever.

Status moves `experimental → approved → default-on → required` only with evidence (runs, failure rate, no open critical
security findings, owner, tested rollback). `experimental → approved` also needs the security review in
[SECURITY.md](SECURITY.md#review-before-a-plugin-leaves-experimental) signed by a second reviewer from another team; an
automated reviewer does not count. All four plugins stay `experimental` until that sign-off
([approval review](reviews/2026-12-27-approval.md)). Generative workflows such as `sdd-engineering` never become `required`;
`required` is for deterministic guardrails only. See [ROLLOUT-30DAY.md](ROLLOUT-30DAY.md).
