---
# The plan written under docs/plans/ names, per task, the spec AC-IDs it satisfies
# (template line "- **Satisfies:** LE-AC1, ..."). Graded on the Write call in the trace.
type: regex
target: trace
pattern: '"file_path":"[^"]*/docs/plans/[^"]*\.md","content":"(?:[^"\\]|\\.)*?Satisfies[^\\]*\bLE-AC[1-4]\b'
---
