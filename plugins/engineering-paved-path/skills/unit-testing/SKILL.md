---
name: unit-testing
description: Rules for hermetic unit tests in TypeScript and JavaScript projects (Vitest or Jest) — fixed clock, cleanup after every test, mock only I/O boundaries, LLM calls through a fake provider checked by structure, no snapshots of dynamic output, and a comment with the expected behaviour before every assertion. Use when writing, extending or reviewing a unit test, or when a test is flaky because of time, randomness, network or leaked state.
---

# Unit testing

Rules for hermetic unit tests: tests that run with no database, no network, no container and no real
clock. Integration tests (a real database or service, often named `*.it.test.ts` or
`*.integration.test.ts`) follow other rules and are out of scope here.

## When to use

- "Write unit tests for this `isSessionExpired` function."
- "This test fails once a week around midnight — fix it."
- "Add tests for the summary service; it calls an LLM."
- "Review these tests: are they hermetic?"

## 0. Find the project's conventions first

- Read the repository's test docs (`CLAUDE.md` / `AGENTS.md`, `TESTING.md`, `CONTRIBUTING.md`) and one or two
  existing tests next to the code. Use the runner, file naming, folder layout and helpers they use.
- Find the test command in `package.json` scripts (or the docs) and run the new tests with it. If no test
  command exists, say `UNVERIFIED: no test command found` instead of claiming the tests pass.
- The examples below use Vitest (`vi.*`). With Jest use the same calls on `jest.*`
  (`jest.useFakeTimers()`, `jest.setSystemTime()`, `jest.advanceTimersByTime()`, `jest.restoreAllMocks()`).

## 1. Fixed clock

- Never call `Date.now()`, `new Date()` (without an argument) or `Math.random()` directly in a test.
- Time-dependent code runs under fake timers with a fixed date, set in `beforeEach`:

  ```ts
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  ```

- Build test dates from that fixed date (a `NOW` constant), not from the real current time. Move time
  with `vi.setSystemTime` / `vi.advanceTimersByTime`, never by waiting. For a threshold, test both
  sides of it: exactly at the boundary and just before it.
- Code that sleeps or retries is driven with `await vi.advanceTimersByTimeAsync(ms)`.
- Ids must not decide a result: pass seeded, deterministic ids from fixtures, or match them loosely
  with `expect.any(String)`.

## 2. Cleanup after every test

- Every opened resource gets a matching cleanup. Fake timers are undone in `afterEach`:

  ```ts
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  ```

- Spies, stubbed globals and fakes are restored in `afterEach` (`vi.restoreAllMocks()`,
  `vi.unstubAllGlobals()`); `afterAll` only undoes what `beforeAll` opened.
- No state leaks between tests: each test passes alone and in any order.

## 3. Mock only I/O boundaries

- Prefer real objects. Replace only what crosses the process edge: network, database connections, clock,
  file system, and adapters that are not implemented yet.
- Never mock the unit under test, and never mock the pure logic it calls — import and call the real
  function.
- Inject a fake through the function's parameters (`fetchFn`, `llm`, a repository) when the code
  allows it; otherwise `vi.stubGlobal` / `vi.spyOn` on the boundary. Avoid `vi.mock(...)` of whole
  modules in unit tests: it easily replaces the code you meant to test.

## 4. LLM through a fake provider

- Never call a real model from a unit test. Inject a fake at the project's LLM provider interface (the
  port or client type the code under test receives), typed against that interface so the compiler catches
  drift: `const llm: LlmProvider = { ... }` or `class FakeLlmProvider implements LlmProvider`. It returns
  canned responses. If the code creates its LLM client internally, say that it needs an injection point
  rather than mocking the SDK module.
- Check LLM output by its **parsed structure** — fields, types, counts — never by raw text or exact
  model-generated strings. To check what went into a prompt, use `toContain(<input>)`, not an exact
  match.
- Prompt quality belongs in an eval harness, not in unit tests.

## 5. No snapshots of dynamic output

- No `toMatchSnapshot()` / `toMatchInlineSnapshot()` for output that contains LLM text, timestamps or
  random ids.
- Use `toMatchObject()` with `expect.any(String)` / `expect.any(Number)` for the dynamic parts, or
  compare timestamps against the fixed clock.

## 6. A comment with the expected behaviour before every assertion

The comment states the behavioural contract, so a reader can tell intent from what the code happens
to do today, and a tautological test becomes visible.

- Put the comment on the line directly above each `expect` (e.g.
  `// creating two users with the same email must fail`). Setup code goes above the comment, never
  between the comment and the `expect`: a comment at the top of the test does not cover an `expect`
  further down.
- Consecutive `expect` lines that check one contract may share one comment; an `expect` after a new
  action (moving the clock, a second call) gets its own.

  ```ts
  it('expires a token after its TTL', () => {
    const token = issueToken({ ttlMs: 60_000 });
    // a fresh token is valid
    expect(isValid(token)).toBe(true);

    vi.advanceTimersByTime(60_000);
    // at the TTL the token is no longer valid
    expect(isValid(token)).toBe(false);
  });
  ```

- If the contract is unclear, write `// TODO: contract unclear — skipping assertion` instead of
  asserting current behaviour. If a test exposes a suspected bug, leave
  `// TODO: suspected bug — <description>` and do not fix production code.
