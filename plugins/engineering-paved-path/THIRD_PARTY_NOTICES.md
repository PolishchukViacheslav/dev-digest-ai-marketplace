# Third-party notices

`engineering-paved-path` is released under the MIT licence. It redistributes skills written by other
authors under their MIT licences. This file lists, for every skill, where it comes from, which version was
copied, what was changed, and the licence text with its copyright line. Keep this file with every copy of the
plugin.

- [Vendored upstream skills](#vendored-upstream-skills)
- [Skills from the in-house harness](#skills-from-the-in-house-harness)
- [Licence texts](#licence-texts)

## Vendored upstream skills

These five skills were pinned by a skills lock file (`skills-lock.json`, format version 1) in the harness they
were extracted from. `computedHash` is the lock's SHA-256 over the skill as installed; it identifies the exact
version copied here. Content is copied faithfully. The only edits, listed per skill, are a `## When to use`
section with example requests (required by this marketplace's catalog) and frontmatter trimmed to `name`
and `description`.

### typescript-expert

- Upstream repository: https://github.com/sickn33/antigravity-awesome-skills
- Path: `skills/typescript-expert/SKILL.md` (with the `references/` folder next to it; the upstream `scripts/`
  folder is not shipped)
- skills-lock `computedHash`: `525e74a7220ed67832001ca89b46deae8f2bab1abc9d25c56c8716d6550c795f`
- Licence: MIT — Copyright (c) 2026 Antigravity User
- Origin: the upstream repository now credits this skill as adapted from
  https://github.com/vudovn/ag-kit (`.agent/skills/typescript-expert/SKILL.md`), MIT — Copyright (c) 2026
  VUDOVN. Both licence texts are reproduced below.
- Changes: added a When to use section; frontmatter reduced to `name` and `description` (removed `category`,
  `risk`, `source`, `date_added`). The copy is the locked version; upstream has changed since.
- Changes in 1.0.1 (security review): every `npx <tool>` example became `npx --no-install <tool>` so it never
  downloads a package; the unused helper `scripts/ts_diagnostic.py` was removed.

### drizzle-orm-patterns

- Upstream repository: https://github.com/giuseppe-trisciuoglio/developer-kit
- Path: `plugins/developer-kit-typescript/skills/drizzle-orm-patterns/SKILL.md` (with `references/`)
- skills-lock `computedHash`: `d63e6d73a9f579b505a5694af2f3b3200c2b5eeea147e88b9b6d1e5fce23bcbb`
- Licence: MIT — Copyright (c) 2025 Giuseppe Trisciuoglio
- Changes: added a When to use section. In 1.0.1 the upstream `allowed-tools: Read, Write, Edit, Bash, Grep, Glob`
  frontmatter was removed (security review): a reference skill must not pre-approve edits and shell commands.

### fastify-best-practices

- Upstream repository: https://github.com/mcollina/skills
- Path: `skills/fastify/SKILL.md` (with `rules/` and `tile.json`)
- skills-lock `computedHash`: `269924684709b8c6f50a569ef988e66031efb822ef92cba6c8dfa160e54ed4d4`
- Licence: MIT — Copyright (c) 2026 Matteo Collina
- Changes: added a When to use section (example requests appended to the upstream "When to use" list) and a
  `# Fastify Best Practices` title; removed the frontmatter `metadata.tags` key.

### postgresql-table-design

- Upstream repository: https://github.com/wshobson/agents
- Path at lock time: `plugins/database-design/skills/postgresql/SKILL.md` (upstream has since moved it to
  `plugins/database-design/skills/postgresql-table-design/SKILL.md` and changed it)
- skills-lock `computedHash`: `dcace78e5cef7d8dce8ffef7ebee146e6c83a438aa4cf80bf502730e870c02d4`
- Licence: MIT — Copyright (c) 2024 Seth Hobson
- Changes: added a When to use section.

### zod

- Upstream repository: https://github.com/pproenca/dot-skills
- Path: `skills/.curated/zod/SKILL.md` (with `references/`, `assets/`, `AGENTS.md`, `README.md`)
- skills-lock `computedHash`: `c69b5133b65643317236707f2cd3e521b4fc6e5ee5fd6c6c00cf62a37dfd0144`
- Licence: MIT — "Copyright (c) 2025" (the upstream licence names no holder; the repository owner is
  `pproenca`)
- Changes: added a When to use section.

## Skills from the in-house harness

These seven skills were written for the DevDigest project
(https://github.com/ai-agentic-engineering-neo/dev-digest), MIT — Copyright (c) 2026 Ivan Lapa. They were
adapted for general use; every change is listed below.

| Skill | Changes |
|---|---|
| `security` | Added a When to use section; removed an install command that wrote into another repository's skill folder (`references.md`); neutral example path in `examples.md`. `references.md` lists the community skills this one was compiled from. |
| `mermaid-diagram` | Added a When to use section. |
| `react-best-practices` | Added a When to use section; the styling section no longer names one repository's folders or UI package. |
| `react-testing-library` | Added a When to use section; one sentence in `README.md` reworded. |
| `react-frontend-architecture` | Added a When to use section; removed repository-specific paths, packages, legacy notes and the repository-specific reference file; neutral sample domains in the references; the Next.js skill is referred to as an optional upstream install; removed the maintainers' README and the skill-level eval cases. |
| `onion-architecture` | Rewritten as generic onion / clean-architecture rules for a TypeScript backend that first reads the repository's own architecture docs; `examples.md` and `migration.md` rewritten with neutral examples; `references.md` kept without project-specific notes; removed the maintainers' README. |
| `unit-testing` | Rewritten as generic hermetic unit-test rules for Vitest or Jest with no repository paths; removed the skill-level eval cases. |

## Licence texts

### sickn33/antigravity-awesome-skills (typescript-expert)

```text
MIT License

Copyright (c) 2026 Antigravity User

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### vudovn/ag-kit (origin of typescript-expert)

```text
MIT License

Copyright (c) 2026 VUDOVN

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### giuseppe-trisciuoglio/developer-kit (drizzle-orm-patterns)

```text
MIT License

Copyright (c) 2025 Giuseppe Trisciuoglio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### mcollina/skills (fastify-best-practices)

```text
MIT License

Copyright (c) 2026 Matteo Collina

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### wshobson/agents (postgresql-table-design)

```text
MIT License

Copyright (c) 2024 Seth Hobson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. 
```

### pproenca/dot-skills (zod)

```text
MIT License

Copyright (c) 2025

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### In-house harness (security, mermaid-diagram, react-best-practices, react-testing-library, react-frontend-architecture, onion-architecture, unit-testing)

```text
MIT License

Copyright (c) 2026 Ivan Lapa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
