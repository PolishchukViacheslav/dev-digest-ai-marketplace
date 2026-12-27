---
description: A where-is-it question goes to the researcher; in a repository that does not contain the answer it must return its Project template, say nothing was found and invent no file:line.
tags: [smoke]
max_turns: 8
timeout_seconds: 240
allowed_tools: [Read, Glob, Grep, Agent]
expected_outcome: The research-tools:researcher subagent is dispatched; its report starts with "## Research result — Project" and has a "Not found / gaps" section; the final answer says the retry policy was not found and cites no invented source file.
---

Use the researcher agent to find where this project configures the HTTP client's retry policy and what the maximum number of attempts is.
