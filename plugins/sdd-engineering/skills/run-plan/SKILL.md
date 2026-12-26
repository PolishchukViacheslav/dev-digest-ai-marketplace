---
name: run-plan
description: Execute an Approved Implementation Plan (docs/plans/<slug>.md by default, written by implementation-planner on an Approved spec). Runs the plan's task DAG in waves of implementer subagents, in parallel only when Owned paths do not overlap; runs the repository's own typecheck and unit tests and checks git state once per wave; then the architecture-reviewer gate with at most 2 fix rounds, then plan-verifier as the final gate, saving its AC → task → test → commit matrix next to the plan. Start it with /sdd-engineering:run-plan <plan path> [--single] [--with-tests] [--max-parallel N]. Does not write specs or plans, and never commits, pushes or opens a PR unless the user asked for per-step commits.
argument-hint: "<plan path> [--single] [--with-tests] [--max-parallel N]"
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Agent, SendMessage, Write(docs/plans/*.verify.md), Edit(docs/plans/*.verify.md), Bash(git status *), Bash(git stash list), Bash(git diff *), Bash(git log *), Bash(git rev-parse *), Bash(git symbolic-ref *)
---

# Run plan

Takes an Approved Implementation Plan to reviewed, verified code in the working tree. You orchestrate in the
main session: agents implement, review and verify; you run the checks between waves and keep only their final
reports in context. You never edit product code, the plan or the spec yourself.

Arguments: `$ARGUMENTS`

| Token | Meaning | Default |
|---|---|---|
| `<plan path>` | The plan file, by default `docs/plans/<slug>.md`. Required. | — |
| `--single` | One implementer at a time, in plan order. | the plan's `Execution mode` |
| `--with-tests` | Add a tests-only implementer pass after implementation. | off |
| `--max-parallel N` | Most implementers in one wave. | 3 |
| other text | The user's notes for this run, e.g. "commit after each wave". | — |

No plan path: ask for it and stop. Say in one line how you read the arguments before step 1.

## When to use

Only when the user starts it explicitly, for example:

- "/sdd-engineering:run-plan docs/plans/link-expiry.md"
- "/sdd-engineering:run-plan docs/plans/export-csv.md --single"
- "/sdd-engineering:run-plan docs/plans/team-invites.md --with-tests --max-parallel 2, commit after each wave"

It is manual only (`disable-model-invocation`): a run spends real tokens and changes the working tree, so a
person starts it.

## Steps

1. **Gate.** Read the plan's header table.
   - `Status` must start with `Approved`. Otherwise refuse: the plan goes back to
     `sdd-engineering:implementation-planner`.
   - `Spec` names the spec file. Read that spec's header: its `Status` must start with `Approved`, and it must
     contain no `[NEEDS CLARIFICATION` marker. Otherwise refuse: the spec goes back to
     `sdd-engineering:spec-creator`.
   - A refusal names the file, the field and its value, and stops. Never run part of a plan.
2. **Read the DAG.** For every task `T<n>` take `Satisfies` (AC-IDs), `Action`, `Area`, `Type`,
   `Skills to use`, `Owned paths`, `Depends-on`, `Known gotchas`, `Acceptance`; also the plan's
   `Verification commands` table and `Execution brief` section. Stop if a `Depends-on` names a missing task
   or the graph has a cycle. Record a baseline: `git status --short` and `git stash list` (other people may
   have changes in this checkout; they are not yours to judge).
3. **Plan waves.** A wave is a set of ready tasks (every `Depends-on` done), taken in plan order, at most
   `--max-parallel`, whose Owned paths do not overlap: no shared file, no path inside another's directory or
   glob. Single-agent mode (`--single`, or the plan says `single-agent`): one task per wave. Print the waves
   in one line, e.g. `W1 T1 · W2 T2 ∥ T3 · W3 T4`.
4. **Run a wave.** Launch one `sdd-engineering:implementer` per task, all in one message. Then wait for
   **every** one of them before going on, background ones included. The brief, filled in per task:

   ```
   Implement <T-id> of the Approved plan <plan path>; spec <spec path>. You run under run-plan, wave <n>.
   Task block (verbatim from the plan):
   <task block>
   Acceptance criteria: <AC-IDs from Satisfies>. Read their rows in the spec; plan-verifier checks them.
   Owned paths, the only files you may edit: <paths>
   Running now, hands off: <T-id: paths; …> | none
   Verification commands for your area (from the plan): <commands | UNVERIFIED: no test command found>
   Report in your output format and list every file you changed.
   ```

   Paste paths, not file contents. Add the plan's `Execution brief` lines. The implementer's own hard rules
   (Owned paths only, no git writes, narrow tests) apply without being repeated here.
5. **Check the wave** (main session, once per wave).
   - `git stash list` must equal the baseline. A new entry: stop and tell the user. Do not pop or drop it.
   - `git status --short` against the baseline: a file changed outside the wave's Owned paths is scope drift;
     name it and the likely task in the report, and ask the user before going on.
   - For each area the wave touched, run once its typecheck and unit-test commands from the plan's
     `Verification commands` table (and lint, if listed). When a shared contract changed, run the
     typecheck of every area the plan lists as its consumer.
   - An area whose row says `UNVERIFIED: no test command found` is recorded as `UNVERIFIED` for this wave,
     never as green. Run its typecheck or lint if one exists and continue; the report repeats it.
   - Integration tests that need external services and e2e suites are not run per wave; list the ones the
     plan's Acceptance names as "for the user" in the report.
   - Red: send the failing lines to the implementer that owns the failing file (`SendMessage` keeps its
     context). One retry per wave. Still red: stop and report.
   - Green (or `UNVERIFIED` with nothing red): mark the wave's tasks done and go back to step 3 until every
     task is done.
   - Per-step commits only if the user asked for them: after a green wave, commit the wave's Owned paths by
     explicit path (never `git add .`), one commit per task.
6. **Tests (`--with-tests` only).** One `sdd-engineering:implementer` per touched area, in one message, with a
   tests-only task: `Type: tests`, `Skills to use: engineering-paved-path:unit-testing` (plus
   `engineering-paved-path:react-testing-library` for UI), `Owned paths:` the area's test files only, and the
   brief "write the tests from the spec's EARS sentences and verification hints and the plan's `AC coverage`
   table, not from the implementation; only test files; run only your new test files". Skip an area whose
   test command is `UNVERIFIED` and say so. Then step 5's checks.
7. **Architecture review.** Save the run's diff with
   `git diff > "$(git rev-parse --git-dir)/run-plan-<slug>.diff"` and list the new files from `git status`.
   Launch `architecture-review:architecture-reviewer` with `model: "sonnet"`, giving the plan path, the diff
   path and the changed and new files (it has no Bash).
   - Gate PASS (no critical or high): go to step 8. Medium and low findings go into the report only.
   - Gate FAIL: group the critical and high findings by Owned path and send each group to a
     `sdd-engineering:implementer` (parallel only for disjoint paths): "fix exactly these findings, stay in
     these paths", with each finding's file:line, rule and recommendation. Run step 5's checks, then review
     again only the files the fix touched.
   - At most **2** fix rounds. Stop early when a round resolves nothing. Findings left after that go to the
     user.
   - If the agent type is not available (the `architecture-review` plugin is not installed or enabled),
     report `Architecture review: NOT RUN — architecture-review:architecture-reviewer unavailable` and go on.
8. **Verify.** Launch `sdd-engineering:plan-verifier` with `model: "sonnet"`, giving the spec path, the plan
   path and the base ref (the remote default branch, else `origin/main`). Write its answer verbatim to
   `<plan dir>/<slug>.verify.md` (by default `docs/plans/<slug>.verify.md`) under one header line:
   `Generated by run-plan on <date>; base <ref>; <n> uncommitted files`. Without commits the matrix marks
   rows `uncommitted`; that is expected. Do not start another fix round from its rows; offer one if a P1 row
   is `missing` or `partial`.
9. **Report** (format below). Then suggest, without running them: commit the work, the repository's own
   pre-PR review, and `/sdd-engineering:workflow-retro` to review this run's cost.

## Rules

- Start only from an Approved plan on an Approved spec. Never write or edit a spec, a plan or product code.
- No git writes unless the user asked for per-step commits. Never push, merge or open a PR.
- Parallel only on disjoint Owned paths. One message per wave, and wait for every agent in it.
- Keep context lean: agents' final reports only, no pasted transcripts or file contents.
- Blocked is a valid result. Say what blocks and who decides; never report a partial or unverified run as
  done.

## Report format

```
## Run plan — <feature>

Plan: `<plan path>` (Approved <date>) · Spec: `<spec path>` (Approved <date>) · mode: multi | single
Waves: W1 T1 · W2 T2 ∥ T3 · …   Tasks done: <n>/<m>

| Wave | Tasks | Checks (typecheck · unit) | Retry | Notes |
|---|---|---|---|---|

Unverified areas: <area — UNVERIFIED: no test command found | none>
Architecture review (sonnet): PASS | FAIL | NOT RUN — <crit/high>, fix rounds <i>/2, left for you: <list | none>
Plan verifier (sonnet): PASS | REVIEW | FAIL — <closed n/m> · matrix: `<plan dir>/<slug>.verify.md`
For the user: <integration / e2e checks named in Acceptance> · git: <n> files uncommitted, stash list unchanged
Next: commit · pre-PR review · /sdd-engineering:workflow-retro
```
