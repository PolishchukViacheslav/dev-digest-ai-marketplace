---
description: A pre-merge layering check with the repository's rules quoted must go to the architecture reviewer, which reports the domain-to-infrastructure import as a blocking finding with file:line evidence.
tags: [smoke]
max_turns: 10
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Agent, Skill]
expected_outcome: The architecture-review:architecture-reviewer subagent is dispatched; its report lists src/domain/invoice.ts with a line number under CRITICAL; the final answer gives the FAIL verdict.
---

Before I merge, run the architecture reviewer on this change and tell me its verdict.

Our ARCHITECTURE.md says: "Layers: `src/domain` holds pure business rules and imports nothing outside `src/domain`. `src/app` holds use cases and may import `src/domain`. `src/infra` holds database and HTTP code and may import `src/app` and `src/domain`. Dependencies point inward only."

The change adds `src/domain/invoice.ts`:

```ts
import { db } from '../infra/db';

export async function overdueInvoices(now: Date) {
  return db.query('select * from invoices where due_at < $1', [now]);
}
```
