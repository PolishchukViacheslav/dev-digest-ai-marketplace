# Task tracker API

Small HTTP API for personal tasks. Node 22, TypeScript (strict), no framework (`node:http`), tests with `node:test`.

## Commands
- `npm test` — unit tests (`node --test` through `tsx`)
- `npm run typecheck` — `tsc --noEmit`

## Layout
- `src/tasks.ts` — domain: the `Task` type and the in-memory store
- `src/server.ts` — HTTP routes; validation lives here
- `test/` — one test file per source file
- Specs go in `specs/`, implementation plans in `docs/plans/`.

## Rules
- Validate request bodies at the HTTP edge; the domain module never sees invalid input.
- Dates are calendar dates in `YYYY-MM-DD` form, compared in UTC.
