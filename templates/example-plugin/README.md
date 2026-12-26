# example-plugin

Template for a new plugin. Copy it to `plugins/<your-plugin>/` and follow [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Use case

The job this plugin does, for whom, and when not to use it.

## Components

| Component | Kind | Why it is in this plugin |
|---|---|---|
| `example-skill` | skill | replace |

## Requirements

- Claude Code 2.1.110 or later.
- External tools, network access and secret slots (none for this template).

## Installation

```bash
claude plugin marketplace add PolishchukViacheslav/dev-digest-ai-marketplace
claude plugin install example-plugin@dev-digest-ai-marketplace                  # user scope
claude plugin install example-plugin@dev-digest-ai-marketplace --scope project  # shared through .claude/settings.json
```

Then `/reload-plugins` in an open session, or start a new one.

## Quick start

One real request, which component activates, and what the result looks like.

## Verification

```bash
claude plugin eval example-plugin@dev-digest-ai-marketplace --no-publish --tag smoke --runs 1
```

Green means every grader of the smoke case passed.

## Support

Owner: `<your team>` · backup owner: `<second person>` · issues: label `example-plugin`.
