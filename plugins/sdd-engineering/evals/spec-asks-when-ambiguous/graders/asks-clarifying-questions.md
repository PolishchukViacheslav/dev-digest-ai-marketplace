---
type: llm
---

The user asked, in one line and with no other context, for a spec for "adding notifications to our app".
The request does not say who is notified, what triggers a notification, through which channel, or what
counts as done.

PASS if the final reply asks the user at least two clarifying questions about what the feature should do
(for example who receives notifications, which events trigger them, which channels, opt-out or preferences)
before treating those points as settled. Proposed defaults next to the questions are fine. A reply that
mentions a draft whose undecided points are clearly marked as open questions also passes.

FAIL if the reply presents a finished specification or a list of requirements as decided (for example
fixed channels, triggers and recipients) without asking the user about them, or if it asks nothing.
