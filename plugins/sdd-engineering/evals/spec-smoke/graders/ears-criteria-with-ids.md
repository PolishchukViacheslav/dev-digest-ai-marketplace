---
# The spec written under specs/ has at least one acceptance-criterion row with a stable ID, a priority
# and an event-driven EARS sentence: | LE-AC1 | P1 | WHEN <trigger>, the system SHALL <response>. |
# Graded on the Write call in the trace because the file name carries the run's date.
type: regex
target: trace
pattern: '"file_path":"[^"]*/specs/[^"]*\.md","content":"(?:[^"\\]|\\.)*?\b[A-Z]{2,4}-AC[0-9]+\s*\|\s*P[1-3]\s*\|\s*WHEN\b[^|]*\bSHALL\b'
---
