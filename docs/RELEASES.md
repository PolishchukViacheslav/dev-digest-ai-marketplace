# Releases, updates and rollback

How a plugin version gets from a pull request to users, how users update, and how a team returns to the last
verified release. Commands are the documented Claude Code CLI (2.1.110+; checked on 2.1.332). Claude Code has **no**
`plugin rollback` command, no plugin lockfile and no install-time permission preview; this document does not pretend
otherwise.

- [Versioning](#versioning)
- [What identifies a release](#what-identifies-a-release)
- [Release a plugin](#release-a-plugin)
- [Channels: latest and stable](#channels-latest-and-stable)
- [Update: catalog, plugin, session](#update-catalog-plugin-session)
- [Auto-update](#auto-update)
- [Roll back to the last verified release](#roll-back-to-the-last-verified-release)
- [Audit trail](#audit-trail)

## Versioning

Every plugin has its own version in `plugins/<name>/.claude-plugin/plugin.json` and follows SemVer:

| Bump | When | Example |
|---|---|---|
| patch `x.y.Z` | behaviour fix inside the declared contract | a clearer report footer in `researcher` |
| minor `x.Y.0` | new backward-compatible capability | spec-creator refuses to finish a spec while a mandatory requirement has no acceptance criterion |
| major `X.0.0` | changed inputs/outputs, new required dependency, changed workflow, removed component | renaming an agent that other plugins dispatch |

A prompt has no stable semantics the way a function signature does: one changed sentence can change activation or
output. So **every** change to a skill, agent, hook or MCP config bumps the version (CI fails a pull request that
changes a plugin without a bump) and runs the plugin's evals.

`version` is Claude Code's cache key. A new commit with the same version never reaches users: `claude plugin update`
compares versions and keeps the cached copy.

## What identifies a release

| Signal | What it tells you |
|---|---|
| `version` in `plugin.json` | the declared kind of change |
| tag `<plugin>--v<version>` + its commit SHA | the exact bytes of the release |
| CI run on that SHA | structure and validation passed on those bytes |
| `plugins/<name>/evals/REPORT.md` | how that version behaved on its eval cases |
| CHANGELOG entry | what changed for users |

A version number alone is not a pin. Pin with the tag and the 40-character SHA (the stable channel does).

## Release a plugin

Release dependencies before the plugins that need their new versions. For the first release the order was:
`engineering-paved-path`, `research-tools`, `architecture-review`, then `sdd-engineering`.

1. Open a pull request that bumps `version`, adds the CHANGELOG entry and, for behaviour changes, a new or updated eval
   case. CI (`validate.yml`) must be green; the owner from `CODEOWNERS` approves.
2. Run the evals locally (they call the model with your Claude Code login, so they are not part of CI):

   ```bash
   node scripts/run-evals.mjs <name> --runs 5 --threshold 0.8 --report   # loads the dependencies, writes evals/REPORT.md
   ```

   **Release gate.** A case passes when its mean score over at least 5 runs is 0.8 or more; `release.sh` refuses a
   report with fewer runs or a lower threshold. Model behaviour varies between runs, so a gate of 1.00 over two or
   three runs fails good releases at random: on 2026-12-27 the released `sdd-engineering` 1.1.1 itself scored 0.90 on
   `spec-smoke` and 0.87 on `spec-covers-every-requirement` over 5 runs
   ([approval review](reviews/2026-12-27-approval.md#release-evals-of-the-fixed-versions)). The report lists every
   grader that failed in any run. In the pull request, explain each case below 1.00. If the release changed that
   behaviour, also run the previous release on the same case with the same number of runs and show that the new one
   is not worse.

   Commit `evals/REPORT.md` in the same pull request.
3. Merge. Wait for `validate.yml` to pass on the merge commit on `main`.
4. Tag from an up-to-date `main`:

   ```bash
   scripts/release.sh <name>            # dry run: checks and prints the tag it would create
   scripts/release.sh <name> --push     # creates and pushes <name>--v<version>
   ```

   `release.sh` refuses to tag when the tree is dirty, when `HEAD` is not `origin/main`, when the CI run for `HEAD`
   is not green, when `evals/REPORT.md` is missing or belongs to another version, or when the tag exists. It then
   runs `claude plugin tag --push`, which validates the plugin, checks that `plugin.json` and the marketplace entry
   agree, and creates the tag.
5. Never move or delete a pushed release tag. Fix forward with a new patch version.
6. `release.sh` then requests a catalog rebuild from `main` (`gh workflow run pages.yml --ref main`), so
   **What's new** shows the tag and its SHA. `pages.yml` also runs on `*--v*` tag pushes, and the `github-pages`
   environment accepts them, but a tag deployment of the same commit as the last `main` deployment did not always
   replace the live site — the explicit rebuild is what makes the feed current.

## Channels: latest and stable

| Channel | Marketplace name | Add with | Follows |
|---|---|---|---|
| latest | `dev-digest-ai-marketplace` | `claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace` | `main` |
| stable | `dev-digest-ai-marketplace-stable` | `claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace#stable` | the `stable` branch: a catalog whose entries are pinned to verified release tags by `ref` **and** `sha` |

The two catalogs have different `name`s, as Claude Code requires: it identifies a marketplace by name, so two
marketplaces with the same name cannot be registered at once.

The stable catalog is generated, never hand-edited:

```bash
node scripts/promote-stable.mjs sdd-engineering@1.0.0 engineering-paved-path@1.0.0 \
  research-tools@1.0.0 architecture-review@1.0.0           # writes the catalog, prints the diff
node scripts/promote-stable.mjs … --push                     # commits it to the stable branch and pushes
```

Each entry becomes a `git-subdir` source with `ref: "<plugin>--v<version>"` and the tag's 40-character `sha`, so a
moved or deleted tag cannot change what stable users install. Promote a version to stable only after it ran in the
latest channel and its smoke eval passed in a consumer project.

| Stable pins since | engineering-paved-path | research-tools | architecture-review | sdd-engineering | Evidence |
|---|---|---|---|---|---|
| 2026-12-27 (first release) | 1.0.0 | 1.0.0 | 1.0.0 | 1.0.0 | release evals, `eb45020` |
| 2026-12-27 (approval review) | 1.0.1 | 1.0.2 | 1.0.1 | 1.1.2 | [approval review](reviews/2026-12-27-approval.md); consumer smoke on the installed copies 1.00 over 3 runs |

The status-only patches that followed (engineering-paved-path 1.0.2, research-tools 1.0.3, architecture-review 1.0.2,
sdd-engineering 1.1.3: `metadata.status` back to `experimental` until the approval sign-off) change no prompt or tool,
so stable stays on the versions above. Rolling back from latest to stable therefore changes the installed version again
(for example research-tools 1.0.3 → 1.0.2).

**sdd-engineering 1.1.3 is on `main` but not tagged.** Its release eval passed 4 of 6 cases (`spec-smoke` 0.50,
`planner-reads-spec` 0.75), so `release.sh` refuses the tag. The prompts are byte-identical to 1.1.2, and the released
1.1.2 tree scores the same 0.50 on `spec-smoke` in a run on the same evening: in every failing run the main session
wrote the spec itself and never delegated to spec-creator. The eval environment changed, not the plugin. The tag waits
until the gate passes again (follow-up 12 in the [approval review](reviews/2026-12-27-approval.md#follow-ups-from-the-evals));
the gate is not bypassed. Until then the latest channel serves the untagged 1.1.3 from `main`, and the newest tag
`sdd-engineering--v1.1.2` stays the version to pin.

The source of truth is `.claude-plugin/marketplace.json` on the `stable` branch. A security fix is promoted as soon as
its smoke eval passes, because stable must not keep a version a review blocked. After such a promotion, stable and
latest can be the same version. Until the next latest release, rolling back to stable then changes nothing for that
plugin. To return to an older version, use its tag.

## Update: catalog, plugin, session

These are three separate operations; doing only the first or second is a common mistake:

```bash
# 1. Refresh the catalog: what versions exist and where to fetch them
claude plugin marketplace update dev-digest-ai-marketplace

# 2. Update the installed plugin (and install any newly added dependencies)
claude plugin update sdd-engineering@dev-digest-ai-marketplace --scope project

# 3. Load the new files into a session
/reload-plugins          # inside an open session — or start a new session
```

Until step 3, an open session keeps the previous version's hooks, MCP servers and cache paths. Check the result with
`claude plugin list --json` (versions; dependencies resolved from tags show a 12-character commit suffix such as
`1.0.0-8713c5b11005`) and confirm the active version in a new session with telemetry
(`claude_code.plugin_loaded` carries `plugin.version`; `scripts/otel-capture.mjs` receives it locally), then run the
smoke eval on the installed copies with `node scripts/run-evals.mjs --installed <plugin>@<marketplace>`.

## Auto-update

Background auto-update is off for third-party marketplaces by default and `marketplace.json` cannot turn it on.
A user or admin turns it on:

| Who | Where | Change |
|---|---|---|
| one user, interactively | `/plugin` → **Marketplaces** → select `dev-digest-ai-marketplace` → enable auto-update | writes `autoUpdate: true` to `~/.claude/plugins/known_marketplaces.json` (and to the settings file that declares the marketplace, if any) |
| everyone in a repository | `.claude/settings.json` of that repository | `"extraKnownMarketplaces": { "dev-digest-ai-marketplace": { "source": { "source": "github", "repo": "PolishchukViacheslav/dev-digest-ai-marketplace" }, "autoUpdate": true } }` |
| an organization | managed settings | the same entry; a managed `autoUpdate` value cannot be changed by users |

Auto-update runs in interactive sessions: after the first message Claude Code waits a random delay of up to ten
minutes, refreshes marketplaces that have auto-update on and updates their plugins on disk. The next session (or
`/reload-plugins`) loads them. `DISABLE_AUTOUPDATER=1`, `DISABLE_UPDATES=1` or
`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` turn it off unless `FORCE_AUTOUPDATE_PLUGINS=1` is also set.

## Roll back to the last verified release

There is no rollback command; the procedure is: leave the latest channel, install from the stable channel, reload,
verify. `scripts/rollback.sh` runs exactly these documented commands and prints each one first:

```bash
scripts/rollback.sh --scope project          # in the consumer repository
```

1. `claude plugin uninstall sdd-engineering@dev-digest-ai-marketplace --scope project --prune -y` — also removes the
   dependencies that were auto-installed for it (two plugins with the same name from two marketplaces would collide
   in the `engineering-paved-path:` namespace)
2. `claude plugin marketplace remove dev-digest-ai-marketplace --scope project` (`--keep-latest` skips this)
3. `claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace#stable --scope project`
4. `claude plugin install sdd-engineering@dev-digest-ai-marketplace-stable --scope project`
5. `claude plugin list --json` — must show `sdd-engineering` at the stable version with no dependency errors
6. `/reload-plugins` or a new session, then the smoke eval on the installed copies (from a checkout of this
   repository; `claude plugin eval <plugin>@<marketplace>` alone does not load the dependencies on Claude Code 2.1.332):
   `node scripts/run-evals.mjs --installed sdd-engineering@dev-digest-ai-marketplace-stable --project <consumer dir> --tag smoke --runs 1 --allow-tools Write`

Plugin data: these plugins keep no state in the plugin directory (`claude plugin list --json --data-size` shows the
data directory size before and after); specs, plans and retro ledgers live in the consumer repository and are not
touched. If a plugin had changed external state (a hook that installed something, a daemon, a token), reverting files
would not be enough: follow [SECURITY.md](SECURITY.md#after-an-unsafe-release).

Return to latest only after the fix is released and verified: run the steps in reverse (uninstall from stable, prune,
add the latest marketplace, install, reload, smoke eval).

The rehearsal of this procedure, with the exact output, is recorded in [ROLLBACK-REHEARSAL.md](ROLLBACK-REHEARSAL.md).

## Audit trail

Claude Code keeps no project lockfile for plugins. For an audit, keep together:

- `claude plugin list --json` output from the consumer project;
- the version constraints in each `plugin.json`;
- the release tags and their SHAs (`git for-each-ref refs/tags --format='%(refname:short) %(objectname)'`);
- `evals/REPORT.md` for each released version.

The catalog site shows the tag and SHA for every release on the **What's new** page.
