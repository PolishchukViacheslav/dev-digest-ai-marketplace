---
# The spec written under specs/ says WHAT and WHY only: no fenced source code and no function, method or
# class bodies. Mermaid diagrams and shape-level contracts are allowed.
# Graded on the Write call in the trace because the file name carries the run's date.
type: regex
target: trace
match: not_contains
pattern: '"file_path":"[^"]*/specs/[^"]*\.md","content":"(?:[^"\\]|\\.)*?(?:```(?:ts|tsx|js|jsx|typescript|javascript|python|py|go|java|rust|sql)\b|\bfunction\s+\w+\s*\(|\bdef\s+\w+\s*\(|\bclass\s+\w+\s*[({:]|=>\s*\{)'
---
