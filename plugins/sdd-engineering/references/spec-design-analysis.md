# Design analysis for a spec

Read by `sdd-engineering:spec-creator` when the request comes with design sources (screenshots, design
links or files, mockups). A spec is not a transcription of the design. Compare the design sources with the
existing system and list what the design does not say:

- **Uncovered states** — empty, loading, error, degraded/partial data, stale data, no permissions, very
  long lists, narrow screens.
- **Component communication** — which component provides each piece of data, through which existing
  contract, and what the design assumes that the system does not provide today (cite `path:line`).
- **UX improvements** — missing feedback, dead ends, ambiguous labels, missing affordances (retry, link to
  source, copy), accessibility gaps.

Every gap ends in exactly one of: resolved into a criterion with evidence; proposed as a change the user
must confirm (a marker with your proposal); or a Non-goal the user agreed to. Never decide a gap silently.
Record the result in the spec's `Design sources & gaps found` section.
