# dev-digest-ai-marketplace

A team marketplace of [Claude Code](https://code.claude.com/docs/en/plugins) plugins: a spec-driven development
workflow and the shared skills and agents it depends on, extracted from the harness of
[DevDigest](https://github.com/PolishchukViacheslav/dev-digest) and generalized so they work in any repository.

**Catalog:** https://polishchukviacheslav.github.io/dev-digest-ai-marketplace/ — search plugins, skills and agents,
read their docs, see dependencies and copy the install command.

| Plugin | What it gives you | Depends on |
|---|---|---|
| [`sdd-engineering`](plugins/sdd-engineering) | spec-creator → implementation-planner → run-plan (implementer + architecture review gate) → plan-verifier, plus workflow-retro and engineering-insights | the three below |
| [`architecture-review`](plugins/architecture-review) | a read-only architecture reviewer that learns the layer rules from your repository's own docs | engineering-paved-path |
| [`research-tools`](plugins/research-tools) | a read-only researcher for codebase and web questions | — |
| [`engineering-paved-path`](plugins/engineering-paved-path) | one canonical copy of shared technical skills (TypeScript, React, testing, security, architecture, data, diagrams) | — |

## Install

In the repository where you want the workflow (Claude Code 2.1.110 or later):

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace --scope project
claude plugin install sdd-engineering@dev-digest-ai-marketplace --scope project   # installs its three dependencies too
claude plugin list --json                                                          # versions, no dependency errors
```

Then run `/reload-plugins` in an open session (or start a new one). `--scope project` writes
`.claude/settings.json`, so teammates get the same marketplace and plugin after they trust the repository.

Inside a session the same works through `/plugin marketplace add …` and `/plugin install sdd-engineering@dev-digest-ai-marketplace`.

Check that it works — from a checkout of this repository, evaluate the copies your project installed (plugin and
dependencies, straight from the plugin cache; `claude plugin eval <plugin>@<marketplace>` alone does not load a
plugin's dependencies on Claude Code 2.1.332):

```bash
node scripts/run-evals.mjs --installed sdd-engineering@dev-digest-ai-marketplace --project <your repo> \
  --tag smoke --runs 1 --allow-tools Write
```

## Update and roll back

```bash
claude plugin marketplace update dev-digest-ai-marketplace                          # refresh the catalog
claude plugin update sdd-engineering@dev-digest-ai-marketplace --scope project     # update the plugin
# then /reload-plugins or a new session
```

The `stable` channel (`PolishchukViacheslav/dev-digest-ai-marketplace#stable`, marketplace
`dev-digest-ai-marketplace-stable`) pins every plugin to a verified release tag and commit. Returning to it is
`scripts/rollback.sh --scope project`, which runs the documented uninstall / add / install steps; there is no
`plugin rollback` command in Claude Code. Details: [docs/RELEASES.md](docs/RELEASES.md).

## Documentation

| Document | For |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | adding or changing a plugin, local checks, pull request checklist, review rules |
| [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md) | plugin layout, manifest, components, paths, docs, evals, versions |
| [docs/SECURITY.md](docs/SECURITY.md) | what never goes into a plugin, review before approval, what to do after an unsafe release |
| [docs/RELEASES.md](docs/RELEASES.md) | SemVer, release tags, channels, update vs reload, auto-update, rollback |
| [docs/DEPENDENCY-GRAPH.md](docs/DEPENDENCY-GRAPH.md) | how the four plugins depend on each other and why the boundaries are where they are |
| [docs/COMPONENT-INVENTORY.md](docs/COMPONENT-INVENTORY.md) | which source components were packaged, left in the product, or never shipped |
| [docs/COST-BASELINE.md](docs/COST-BASELINE.md) | cost of the SDD workflow, one optimization and its quality gate |
| [docs/ROLLBACK-REHEARSAL.md](docs/ROLLBACK-REHEARSAL.md) | the recorded install → update → rollback rehearsal in another repository |
| [docs/ROLLOUT-30DAY.md](docs/ROLLOUT-30DAY.md) | owners, stages and criteria for the team rollout |
| [docs/SITE-SPEC.md](docs/SITE-SPEC.md) | the catalog site |

## Repository layout

```text
.claude-plugin/marketplace.json   the catalog Claude Code reads
plugins/                          one directory per plugin
templates/example-plugin/         copy this to start a plugin
docs/                             the documents above
scripts/                          validate-marketplace, build-index, eval-report, release, promote-stable, rollback, otel-capture
site/                             catalog website (React + TypeScript + Vite), deployed to GitHub Pages
.github/workflows/                validate.yml (pull requests, main), pages.yml (deploy)
```

## License

MIT, see [LICENSE](LICENSE). Components derived from DevDigest keep its MIT notice; vendored third-party skills keep
theirs — see `plugins/engineering-paved-path/THIRD_PARTY_NOTICES.md`.
