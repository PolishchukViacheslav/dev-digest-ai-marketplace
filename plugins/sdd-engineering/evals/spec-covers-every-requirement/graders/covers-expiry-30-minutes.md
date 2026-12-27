---
# The spec's Requirement coverage table has a mandatory row for requirement 2, the 30-minute expiry, mapped to at least one AC-ID.
# Graded on the spec-creator's Write call in the trace (the file name carries the run's date).
type: regex
target: trace
flags: i
pattern: '\|\s*R[0-9]+\s*\|[^|]*(?:30[- ]?min)[^|]*\|\s*yes\s*\|\s*[A-Z]{2,4}-AC[0-9]+'
---
