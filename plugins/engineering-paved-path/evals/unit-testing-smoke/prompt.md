---
description: A plain request for unit tests of time-dependent code must load the unit-testing skill and produce tests on a fixed clock.
tags: [smoke]
max_turns: 8
timeout_seconds: 240
allowed_tools: [Read, Glob, Grep, Skill]
expected_outcome: The engineering-paved-path:unit-testing skill is invoked; the reply contains a Vitest file that uses fake timers with a fixed system time and restores real timers after each test.
---

Write Vitest unit tests for this function. Put the whole test file in your reply; do not create any files.

```ts
// src/session.ts
export function isExpired(issuedAt: Date, ttlMs: number): boolean {
  return Date.now() - issuedAt.getTime() >= ttlMs;
}
```
