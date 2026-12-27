---
name: engineering-insights
description: Appends substantial, non-obvious engineering findings from the current session to the INSIGHTS.md nearest above the files that were worked on (the repository root's INSIGHTS.md when none exists or the finding spans several areas). Often there is nothing new and it writes nothing. Use at the end of a coding task in a repository; right after fixing a bug or a failing build or test; when an approach turns out to be a dead end; when a fact is measured; when a library, tool or the codebase behaves unexpectedly; when the user corrects the agent; or when the user says "wrap up", "save insights" or "remember this".
---

# Engineering insights

Keeps a short, append-only log of what the next session should know about this codebase, next to the code it
is about. The next agent reads the nearest `INSIGHTS.md` before it starts.

## When to use

- "wrap up" / "save insights" at the end of a coding task
- "remember this: the dev server ignores .env.local"
- right after a failing test or build was fixed and the root cause is known
- when an approach turned out to be a dead end, or a number was measured

## Where entries go

1. The nearest `INSIGHTS.md` above the files the finding is about.
2. A finding that spans several areas, or no `INSIGHTS.md` above the files: the repository root's
   `INSIGHTS.md`.
3. No `INSIGHTS.md` exists there either and there is at least one entry to write: create the root file with
   these sections, in this order: `## What Works`, `## What Doesn't Work`, `## Codebase Patterns`,
   `## Tool & Library Notes`, `## Recurring Errors & Fixes`, `## Session Notes`, `## Open Questions`.

## Steps

1. Read the target `INSIGHTS.md` in full first.
2. Collect candidates from this session: user corrections, fixes with root cause, dead ends, measured facts,
   hidden dependencies, surprising behaviour.
3. Keep only substantial ones: not obvious from reading the code or docs, would save 5+ minutes or prevent a
   wrong change next time, actionable cold from the line alone. Skip one-offs, renames, style, chat replay.
   ✗ "Be careful with env files"  ✓ "dotenv loads only `.env`; `.env.local` is silently ignored → put keys in
   `.env` (src/config.ts:1)"
4. Drop anything the file already says, even in other words. Nothing left → write nothing and reply
   "No new insights". This is the common case.
5. Append each survivor (max 5) at the end of its section: `- YYYY-MM-DD — <finding> → <what to do> (path:line)`;
   evidence is `path:line`, or the command/output that proves it.
6. Only if you added entries, append one Session Notes line: `- YYYY-MM-DD — <task> — <n> entries`.
7. Append-only: never edit, reorder or delete lines; to correct one, append a new dated entry naming what it
   supersedes. Never record secrets or personal data.
8. Finish with one line: what was added (or skipped as already known) and where.
