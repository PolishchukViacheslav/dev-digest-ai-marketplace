---
name: workflow-retro
description: Manual retrospective of a finished multi-agent run (run-plan, the spec-creator → implementation-planner → implementer → reviewer chain, or any batch of subagents). Measures tokens (input, output, cache read, cache write), tool calls by tool, durations, subagent count, launch order and parallelism, and cost when a price table is given; then reports what was hard or easy for each agent, duplicated context and misses, with concrete proposals, and appends one row to the retro ledger (docs/retros/ledger.md by default). Runs only when the user explicitly asks for it by typing /sdd-engineering:workflow-retro [deep] [session:<id>] [label:<text>] [prices:<file>] [ledger:<path>] [no-ledger]. Never triggered automatically.
argument-hint: "[deep] [session:<uuid>] [label:<text>] [prices:<file>] [ledger:<path>] [no-ledger]"
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Edit(docs/retros/ledger.md), Write(docs/retros/ledger.md)
---

# Workflow retro

Looks back at a multi-agent run that already finished: what it cost, where agents struggled, what they did
twice, and what to change next time. You analyse and propose. You do not re-run the workflow and you do not
edit agents, skills, rules, `INSIGHTS.md` or product code.

Arguments: `$ARGUMENTS`

| Token | Meaning |
|---|---|
| (none) | In-context mode: use only what this conversation shows. |
| `deep` | Also run the journal script. Use it whenever numbers matter. |
| `session:<uuid or prefix>` | Session to read in `deep` mode. Default: the newest session of this project, which is normally this one. |
| `label:<text>` | Name of the run for the report and the ledger. Default: the plan slug or the feature name. |
| `prices:<file>` | JSON price table for a cost estimate (format below). Without it, cost is `n/a`. |
| `ledger:<path>` | Ledger file. Default: the location the repository's `CLAUDE.md` / `AGENTS.md` names, else `docs/retros/ledger.md`. |
| `no-ledger` | Report in chat only. |

## When to use

Only on an explicit request from the user, for example:

- "/sdd-engineering:workflow-retro"
- "/sdd-engineering:workflow-retro deep label:link-expiry"
- "/sdd-engineering:workflow-retro deep session:1a2b3c4d prices:docs/retros/prices.json no-ledger"

Never run it on your own, never chain it from another skill (`run-plan` only suggests it), and never wire it
to a hook or settings. `disable-model-invocation` keeps it out of automatic selection. If you find it was
triggered any other way, stop and tell the user.

## Steps

1. **Scope.** Name the run under review: which agents, which plan or feature, start and end. If the
   conversation holds several separate runs and the user did not say which, ask.
2. **Collect.**
   - **In-context (always).** From this conversation: every Agent call in order, which calls went out in one
     message (parallel), each agent's `<usage>` block (`subagent_tokens`, `tool_uses`, `duration_ms`), its
     final report, retries, `SendMessage` follow-ups, fix-loop rounds and anything the user corrected.
     Limits: `subagent_tokens` is roughly the agent's final context size, not its spend (an agent's
     cache-read tokens in its journal can be tens of times larger); the main session's own spend and agents
     spawned by subagents are invisible. Without `deep`, label every token number "context size, not spend".
   - **Deep.** Run
     `python3 "${CLAUDE_SKILL_DIR}/scripts/analyze_journals.py" --json [--session <id>] [--prices <file>]`.
     The skill does not pre-approve this command, so the user sees a permission prompt; run exactly this
     command line and nothing else through Bash.
     It reads the Claude Code session journals (`~/.claude/projects/<project>/`, or
     `$CLAUDE_CONFIG_DIR/projects/<project>/`) and returns per-agent model, turns, tool calls by name, tool
     errors, input, output, cache-read and cache-write tokens, first and last timestamp, duration, the
     subagent waves with parallelism and peak concurrency, files read by several agents, and Claude Code's
     own cost snapshot when the journal has one. It never prints message text and writes no files. If it
     fails or finds no journals, say so and continue in-context.
3. **Analyse.** Numbers first, then judgement backed by them or by a report line.
   - Cost: spend per agent, cache hit ratio (cache read ÷ input side), the agent on the critical path, cost
     per useful output (per task done, per finding).
   - Process: launch order, real parallelism versus planned, retries and fix-loop rounds, agents that left
     their owned paths, tool errors.
   - Per agent: what was hard (many turns or errors, a long tail, a question back), what was easy (done in
     few turns on the first try).
   - Duplicated context: files several agents read (`duplicated_reads`), the same file re-read by one agent
     (`repeated_reads`), the same facts pasted into several briefs.
   - Misses: what the reviewers, the user or the main session caught after an agent said it was done.
4. **Propose.** At most five, each naming a target, a change and the expected effect. Kinds that usually
   pay: drop duplicated context, preload one shared file into the briefs, split an overloaded role or merge
   two that always run back to back, lower or raise concurrency, a cheaper model for a role that never
   needed the bigger one, a sharper brief where an agent had to ask. No "could be better".
5. **Report** in chat with the format below.
6. **Ledger.** Unless `no-ledger`: append exactly one row to the table in the ledger file, as the last line
   of the table. Never edit or reorder existing rows. Use `n/a` for anything you could not measure. If the
   file does not exist, create it with this header first:

   ```markdown
   # Workflow retro ledger

   One row per workflow retro. Append-only: never edit or reorder rows.

   | date | workflow | source | agents | tokens in / out / cache read / cache write | tool calls | wall | est. cost | top actions | module insights |
   |---|---|---|---|---|---|---|---|---|---|
   ```
7. **Offer**, do not apply. Ask which proposal to apply. Applying one (an agent prompt, a skill, a brief, a
   rule in `INSIGHTS.md` or `CLAUDE.md`) is a separate step the user approves. Insights from a retro are
   never promoted into rules automatically; they stay in the ledger until a person moves them.

## Report format

```
## Workflow retro — <label>

Run: <what ran> · <N> agents (<depth-1> + <nested>) · data: in-context | deep (session <id8>)

| agent | model | turns | tools | in | out | cache read | cache write | dur | cost |
|---|---|---|---|---|---|---|---|---|---|
Totals: in … · out … · cache read … (hit …%) · tool calls … · wall … · cost … (source: prices | cost-state | n/a)
Launch order: planner → (implementer ×2 ‖) → (architecture-reviewer ‖ plan-verifier) → … · peak concurrency …

### Per agent
- <agent>: hard — … · easy — …
### Duplicated context
- <file> read by <n> agents (<which>) → <fix>
### Missed
- <what> — caught by <who>, <when>
### Proposals
1. <target> — <change> → <expected effect>
### Ledger
Appended to <path>: <the row> | skipped (no-ledger)
```

## Ledger row

Fill the columns in the header's order:

- `source`: `deep` or `in-context`. `agents`: total, with nested in brackets, e.g. `9 (0 nested)`.
- Tokens as `1.1k / 605k / 152M / 1.9M`. In-context rows: `n/a` for the split.
- `est. cost`: from `prices:` or, in deep mode without it, Claude Code's cost-state with its time
  (`$31.38 cost-state 19:19`). Otherwise `n/a`.
- `top actions`: 1 to 3 proposals, `; `-separated. `module insights`: `<area>: <finding>` pairs about the
  code, using the area names the repository uses, or `none`. No secrets, no message text, no personal data.

## Price table

`prices:` points to a JSON file, dollars per million tokens, keyed by a substring of the model id; the
longest matching key wins:

```json
{"opus": {"input": 0, "output": 0, "cache_read": 0, "cache_write_5m": 0, "cache_write_1h": 0}}
```

No rates are built in, because they change. Fill them from current published pricing and say in the report
where they came from. Keep the file in the repository (for example `docs/retros/prices.json`) or in your
home directory (for example `~/.claude/sdd-engineering/prices.json`), never inside the plugin directory,
which is replaced on every update. Models with no matching key are left out of the estimate and named in a
note.

## Files

- `scripts/analyze_journals.py`: the deep-mode reader, python3 standard library only, read-only. `--help`
  lists the flags; `--list` shows the project's sessions.
