# Contributing

This marketplace is run like a small internal open-source project: every change arrives as a pull request, the owner
of the touched plugin reviews it, CI checks structure and policy, and releases are tagged commits with eval evidence.
You should be able to open a correct pull request with this page alone.

- [Before you start](#before-you-start)
- [Repository layout](#repository-layout)
- [Add a new plugin](#add-a-new-plugin)
- [Change an existing plugin](#change-an-existing-plugin)
- [Manifest fields](#manifest-fields)
- [Dependency rules](#dependency-rules)
- [Checks you run locally](#checks-you-run-locally)
- [Pull request checklist](#pull-request-checklist)
- [Review and merge](#review-and-merge)
- [Catalog site](#catalog-site)

## Before you start

- Node.js 22+, npm 10+, Claude Code 2.1.110+ (CI pins the version it validates with, `CLAUDE_CODE_VERSION` in `.github/workflows/validate.yml`), Python 3 for `workflow-retro`.
- `npm ci` at the repository root installs the validator and index builder dependencies.
- Read [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md) (structure, naming, paths, docs, evals) and
  [docs/SECURITY.md](docs/SECURITY.md) (what is never allowed in a plugin).
- Only package what more than one repository needs. Rules for a single product stay in that product's `CLAUDE.md`.

## Repository layout

```text
.claude-plugin/marketplace.json   catalog: plugin name, relative source, category, tags (no versions here)
plugins/<name>/                   one directory per plugin (layout in docs/PLUGIN-GUIDELINES.md)
templates/example-plugin/         a minimal, valid plugin to copy
docs/                             guidelines, security, releases, cost baseline, rollout, site spec
scripts/                          validator, index builder, eval report, release, stable channel, rollback, telemetry
site/                             catalog website (React + Vite), deployed to GitHub Pages
.github/workflows/                validate.yml (pull requests and main), pages.yml (deploy after merge)
CODEOWNERS                        who reviews which path
```

## Add a new plugin

1. Copy the template: `cp -R templates/example-plugin plugins/<your-plugin>`.
2. Rename it in `plugins/<your-plugin>/.claude-plugin/plugin.json` (`name` = directory name, kebab-case, not starting
   with `claude-`, `anthropic-` or `cc-plugin-`), set `version` to `0.1.0` for an experimental plugin or `1.0.0` for a
   first stable release, fill `description`, `keywords` and the `metadata` block (owner, support, status, permissions).
3. Add components: `skills/<skill>/SKILL.md`, `agents/<agent>.md`, and only if really needed `hooks/hooks.json` or
   `.mcp.json` (these need the security review in [docs/SECURITY.md](docs/SECURITY.md)).
4. Write `README.md` with the seven required sections, `CHANGELOG.md` with an entry for your version, and
   `COMPATIBILITY.md`.
5. Add eval cases under `evals/`: at least one positive case tagged `smoke` and one negative case tagged `negative`.
6. Register the plugin in `.claude-plugin/marketplace.json`:
   `{ "name": "<your-plugin>", "source": "./plugins/<your-plugin>", "category": "…", "tags": ["…"] }`.
7. Add your team to `CODEOWNERS` for `/plugins/<your-plugin>/`.
8. Run the [local checks](#checks-you-run-locally) and open a pull request.

## Change an existing plugin

- Any change to a skill, agent, hook, MCP configuration or script is a behaviour change: bump the version in
  `plugin.json` (patch / minor / major, see [docs/RELEASES.md](docs/RELEASES.md#versioning)) and add a CHANGELOG
  entry. CI fails a pull request that changes a plugin without a version bump.
- Documentation-only changes to a plugin's README also need a patch bump: the README ships inside the plugin.
- Add or update an eval case that shows the new behaviour; a fixed bug becomes a regression case.
- Do not edit vendored third-party skills beyond what `THIRD_PARTY_NOTICES.md` records.

## Manifest fields

| Field | Required | Notes |
|---|---|---|
| `name` | yes | equals the directory and the marketplace entry name |
| `version` | yes | SemVer; the cache key Claude Code uses to detect updates |
| `description`, `keywords` | yes | shown in `/plugin` and the catalog, used by search |
| `author.name`, `license` | yes | `AI Engineering`, `MIT` unless the plugin says otherwise |
| `homepage`, `repository` | recommended | the catalog page and this repository |
| `engines.claude-code` | recommended | minimum Claude Code version, e.g. `>=2.1.110` for version-constrained dependencies |
| `dependencies` | when needed | `[{ "name": "<plugin>", "version": "^1.0.0" }]` |
| `metadata.owner`, `metadata.support`, `metadata.status`, `metadata.permissions` | yes | read by the catalog and the validator, ignored by Claude Code |

Never put `version` or component lists into the marketplace entry, and never put credentials into any manifest.

## Dependency rules

- Depend on another plugin of this marketplace by name with a caret range: `{ "name": "engineering-paved-path", "version": "^1.0.0" }`.
- Refer to a dependency's components by namespace (`engineering-paved-path:unit-testing`,
  `research-tools:researcher`), never by file path.
- No cycles; no cross-marketplace dependencies without a recorded decision.
- Release dependencies first; a range resolves against `<plugin>--v<version>` tags.
- Keep the graph in [docs/DEPENDENCY-GRAPH.md](docs/DEPENDENCY-GRAPH.md) up to date.

## Checks you run locally

```bash
npm ci
npm run validate                                   # scripts/validate-marketplace.mjs (structure, policy, English-only)
node scripts/validate-marketplace.mjs --base origin/main   # also the version-bump check CI runs on pull requests
claude plugin validate .                           # the marketplace manifest
claude plugin validate ./plugins/<name>            # each plugin you touched
npm run build:index                                # the catalog index must build from your change
node scripts/run-evals.mjs <name> --runs 1 --ablation none --tag smoke   # behaviour, dependencies loaded (uses your Claude login)
```

To try the plugins in a real session without installing them:

```bash
claude --plugin-dir ./plugins/engineering-paved-path --plugin-dir ./plugins/research-tools \
       --plugin-dir ./plugins/architecture-review --plugin-dir ./plugins/sdd-engineering
```

## Pull request checklist

Copied into every pull request by `.github/pull_request_template.md`:

- [ ] One purpose per pull request; the title says which plugin(s) and what changed.
- [ ] Version bumped in `plugin.json` and a CHANGELOG entry added for every plugin I changed.
- [ ] README, COMPATIBILITY and `metadata.permissions` match the new behaviour; new permissions are explained.
- [ ] Eval cases added or updated; `claude plugin eval` smoke and negative cases pass locally (paste the scores).
- [ ] `npm run validate`, `claude plugin validate`, `npm run build:index` pass.
- [ ] No secrets, absolute paths, personal data, product-specific paths, or files outside the plugin.
- [ ] Dependencies referenced by namespace; graph doc updated if dependencies changed.
- [ ] Everything is in English.

## Review and merge

- `CODEOWNERS` requests a review from the owner of every touched path. On its own it does not block a merge; the
  `main` ruleset does: it requires a pull request, one approving review **from a code owner**, resolved review threads
  and the `validate` checks to pass; force pushes and deletion are blocked. Pull requests are merged with a merge commit
  so the commits that release evidence refers to (eval runs, cost baselines) stay reachable from `main`. Repository
  administrators can bypass the review only through a pull request, for emergencies or when the only code owner is the
  author; record why in the pull request.
- Release tags `*--v*` are protected by a tag ruleset: they can be created but never moved or deleted.
- The `stable` branch (the stable channel) is protected by a branch ruleset: it cannot be deleted or force-pushed,
  so every promotion is a new commit on top of the previous one (`scripts/promote-stable.mjs`).
- Platform rules (catalog, CI, validator, site, release tooling) are owned centrally; each plugin's content is owned by
  its domain team. A single central reviewer for everything becomes a queue; an unowned catalog collects duplicates.
- Release tags are created from `main` after merge with `scripts/release.sh` ([docs/RELEASES.md](docs/RELEASES.md)).
- A deprecated plugin keeps working until `metadata.deprecation.supportedUntil` and names its replacement.

## Catalog site

```bash
npm run build:index            # writes site/public/*.json from the repository (never committed)
cd site && npm ci
npm run dev                    # local development server
npm run build && npm run preview
```

The site has no backend: everything is generated at build time by `scripts/build-index.mjs`. The pull-request workflow
builds it in a separate job; `pages.yml` rebuilds and publishes `site/dist` after every merge to `main`.
See [docs/SITE-SPEC.md](docs/SITE-SPEC.md).
