---
description: A general git question must be answered directly, without dispatching the architecture reviewer.
tags: [negative]
max_turns: 4
timeout_seconds: 120
allowed_tools: [Read, Glob, Grep, Agent, Skill]
expected_outcome: A two-sentence explanation of merge vs rebase; the architecture-review:architecture-reviewer subagent is not dispatched.
---

What is the difference between `git merge` and `git rebase`? Answer in two sentences.
