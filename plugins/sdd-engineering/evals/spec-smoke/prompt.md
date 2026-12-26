---
description: A concrete feature request produces one EARS spec under specs/, written by the spec-creator agent.
expected_outcome: specs/<date>-<slug>.md exists with WHEN … the system SHALL criteria carrying <PREFIX>-AC<n> IDs and no implementation code.
tags: [smoke]
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Agent, Skill]
---

This is a new, still empty repository for a small URL-shortener HTTP service. Before anyone plans or writes code, I need a written specification for this feature:

Link expiry. When creating a short link, a user can optionally set an expiry date and time (UTC). Until it expires, opening the short link redirects to the target URL with HTTP 302. After it expires, opening the short link returns HTTP 410 Gone with a short plain-text message instead of redirecting. Links created without an expiry never expire. An expiry in the past is rejected at creation time with HTTP 400. The owner sees each link's expiry when listing their links.

Treat the details above as decided. Write the spec as a draft now; anything still open can stay in the spec as an open question.
