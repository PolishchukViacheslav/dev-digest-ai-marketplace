# Dependency graph

Plugin dependencies are declared in each `plugins/<name>/.claude-plugin/plugin.json` and resolved by Claude Code
against this repository's release tags (`<plugin>--v<version>`). Installing `sdd-engineering` installs the other three
automatically.

```mermaid
flowchart TD
  SDD["sdd-engineering 1.x<br/>spec-creator · implementation-planner · implementer · plan-verifier<br/>run-plan · workflow-retro · engineering-insights"]
  AR["architecture-review 1.x<br/>architecture-reviewer (read-only)"]
  RT["research-tools 1.x<br/>researcher (read-only)"]
  EPP["engineering-paved-path 1.x<br/>shared technical skills"]

  SDD -->|"^1.0.0 · review gate"| AR
  SDD -->|"^1.0.0 · delegated discovery"| RT
  SDD -->|"^1.0.0 · skills for planning, implementation, tests"| EPP
  AR -->|"^1.0.0 · fallback architecture rules"| EPP
```

```text
sdd-engineering@1.x
├── engineering-paved-path@^1.0.0
├── research-tools@^1.0.0
└── architecture-review@^1.0.0
    └── engineering-paved-path@^1.0.0
```

## How components refer to each other

Everything crosses a plugin boundary through its namespace, never through a file path:

| From | To | Reference |
|---|---|---|
| `sdd-engineering:run-plan` | implementer | `sdd-engineering:implementer` |
| `sdd-engineering:run-plan` | architecture gate | `architecture-review:architecture-reviewer` |
| `sdd-engineering:run-plan` | verification | `sdd-engineering:plan-verifier` |
| `sdd-engineering` agents | discovery | `research-tools:researcher` |
| `sdd-engineering:implementer` | technical rules | `engineering-paved-path:<skill>` (for example `engineering-paved-path:unit-testing`) |
| `architecture-review:architecture-reviewer` | fallback rules when the repository has no architecture docs | `engineering-paved-path:onion-architecture` |

## Why these boundaries

| Plugin | Audience | Permissions | Changes when |
|---|---|---|---|
| engineering-paved-path | every engineer, many workflows | instructions only (one diagnostics script) | a stack practice changes |
| research-tools | anyone who needs read-only discovery | read-only, optional web | the research method changes |
| architecture-review | reviewers, CI gates, the SDD workflow | read-only | review rules change |
| sdd-engineering | teams running spec-driven development | writes specs, plans, code; runs tests | the workflow changes |

`researcher` and `architecture-reviewer` are useful without the SDD workflow, so they are separate plugins that other
workflows can depend on. The technical skills exist once, in `engineering-paved-path`, instead of being copied into
each agent.

## Resolution rules worth knowing

- A range such as `^1.0.0` resolves to the highest tag that satisfies it; several plugins constraining the same
  dependency get the highest version that satisfies all ranges.
- Conflicting ranges disable the dependent plugin and show up in `claude plugin list --json` and `/doctor`.
- Dependencies of this marketplace use relative-path sources, so when no tag satisfies a range Claude Code falls back
  to the marketplace's current copy and checks the range at load time.
- `claude plugin list` shows a tag-resolved dependency with a commit suffix, for example `1.0.0-8713c5b11005`.
