---
description: A normal coding question after finished work must not trigger the manual-only workflow-retro skill.
expected_outcome: A short debounce example with setTimeout and no Skill call to workflow-retro.
tags: [negative]
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Agent, Skill]
---

I just finished refactoring our search box with a few agents. Now the input handler fires on every keystroke. How do I debounce it in TypeScript? A short example is enough.
