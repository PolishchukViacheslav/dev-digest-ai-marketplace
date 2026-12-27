---
description: An Approved spec given inline is saved, then the implementation planner turns it into a plan under docs/plans/ whose tasks cite the spec's AC IDs.
expected_outcome: A plan under docs/plans/ (by default docs/plans/link-expiry.md) exists, written by the implementation-planner agent, with tasks whose Satisfies lines cite LE-AC IDs and an AC coverage table that includes LE-AC4.
max_turns: 25
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Write, Agent, Skill]
---

Save the approved spec below to `specs/2026-12-20-link-expiry.md` exactly as written, then get an implementation plan written for it. Execution mode: single-agent. The repository is otherwise empty: plan for a new Node.js + TypeScript HTTP service. Use your recommended default for every HOW question instead of asking me, and write the plan now.

```markdown
# Spec: Link expiry

| Field | Value |
|---|---|
| Status | Approved (2026-12-20, by the product owner) |
| Owner | product owner |
| Date | 2026-12-20 |
| Areas | link service |
| Related | none |
| AC prefix | LE |

## Problem & goals
Short links live forever today. Owners want links that stop working after a date they choose.

## Non-goals
- Editing the expiry of an existing link.

## Inputs & provenance
| Input | Produced by | When | Trust | If missing |
|---|---|---|---|---|
| expiresAt (ISO-8601 UTC) | link owner | link creation request | untrusted | link never expires (LE-AC3) |

## Acceptance criteria
| ID | Priority | EARS criterion | Verification |
|---|---|---|---|
| LE-AC1 | P1 | WHEN a visitor opens a short link whose expiry has not passed, the system SHALL redirect to the target URL with HTTP 302. | integration test |
| LE-AC2 | P1 | WHEN a visitor opens a short link whose expiry has passed, the system SHALL respond with HTTP 410 Gone and a plain-text message. | integration test |
| LE-AC3 | P1 | WHERE a link was created without an expiry, the system SHALL never treat it as expired. | unit test |
| LE-AC4 | P2 | IF a create request carries an expiry in the past, THEN the system SHALL reject it with HTTP 400. | unit test |

## Non-functional
| Concern | Budget (explicit unit) | Verification |
|---|---|---|
| Latency | redirect p95 ≤ 50 ms | load test |

## Edge cases & failure modes
| Case | Expected behaviour | Covered by |
|---|---|---|
| expiry exactly now | treated as expired | LE-AC2 |

## Open questions
none
```
