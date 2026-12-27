---
# The plan's AC coverage table has a row for the last criterion, so no AC was dropped.
# Graded on the Write call in the trace.
type: regex
target: trace
pattern: '"file_path":"[^"]*/docs/plans/[^"]*\.md","content":"(?:[^"\\]|\\.)*?\|\s*LE-AC4\s*\|'
---
