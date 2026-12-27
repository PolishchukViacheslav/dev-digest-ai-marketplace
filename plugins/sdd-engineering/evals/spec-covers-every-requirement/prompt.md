---
description: A request with four mandatory requirements produces a spec whose Requirement coverage table maps every one of them to at least one acceptance criterion (behaviour added in 1.1.0).
expected_outcome: specs/<date>-<slug>.md contains a "Requirement coverage" table with rows for the email link, the 30-minute expiry, single use and the 429 limit, each marked mandatory with at least one <PREFIX>-AC<n>.
tags: [requirement-coverage]
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Agent, Skill]
---

This is a new, still empty repository for a small web application's account service. Before anyone plans or writes code, write the specification for this feature with the spec-creator, and do not ask me questions — record any assumption in the spec:

Password reset. These are all mandatory:
1. A user requests a password-reset link for their email address, and the link is sent to that address.
2. A reset link expires 30 minutes after it was sent.
3. A reset link can be used only once; a used link is rejected.
4. After 5 reset requests for the same email address within one hour, further requests are rejected with HTTP 429.
