# Migration — moving legacy modules into the onion

Read when you touch a file that a layering check already lists as a known violation, or when planning a
layering refactor. One module per task or pull request; behaviour must not change.

## Pick the order

1. List the current violations per module. With dependency-cruiser:
   `npx depcruise src/modules/<name> --config <the repository's config> --no-ignore-known --output-type err-long`.
   Without a tool, grep each module's imports and classify them by ring.
2. Start with a small module that has few violations as the **pilot**: it proves the shapes (ports,
   mapper, wiring) before the big modules copy them.
3. Then take the module with the most logic in its routes: moving that into a service is the biggest win.
4. Leave modules caught in container ↔ service cycles for last; those cycles usually disappear once services
   take `deps` instead of the container.

## Recipe — one module

1. **List** its violations and read its routes, service, repository and helpers.
2. **Ports.** Create `ports.ts` with the store interface(s) the service actually calls. Copy method
   signatures from the repository and replace row types with contract or domain types.
3. **Mapper.** Move row → DTO functions from helpers (or the service) into `mapper.ts`. The store maps before
   returning. Remove exported row types from the store's public surface.
4. **Service on deps.** Change the constructor to `constructor(private readonly deps: XServiceDeps)`.
   Jobs → a `JobQueue` port. Lazily created resources → factory deps (`getClient: () => Promise<Client>`).
5. **Wiring.** Add `wiring.ts` with `createXService(container)`. Routes (and the container, if the service is
   shared) build the service through it.
6. **Thin routes.** Move every ORM call out of routes into store methods, and every decision (fallbacks,
   sync-then-read, status mapping that isn't HTTP) into a service method.
7. **Cross-module imports.** Replace deep imports with the other module's `index.ts` / `types.ts` /
   `ports.ts`, or move the shared piece into the shared kernel.
8. **Job payloads.** Parse with Zod in the handler (R6); drop `payload as T` casts.
9. **Tests.** Add a service test with in-memory fake ports (examples.md section 3); keep or add the store's
   integration test.
10. **Verify and shrink the baseline.** Run the repository's dependency check, typecheck and unit tests.
    If the check uses a known-violations baseline, regenerate it and confirm with `git diff` that entries
    only disappeared.

## Pitfalls

- **Baselines are edge-level.** An existing edge (for example `orders/routes.ts → db/schema.ts`) hides every
  *additional* query in that file. A green check on a legacy file does not mean "this is fine".
- **Barrels leak internals.** A module `index.ts` that re-exports its service, repository and routes satisfies
  R8 on paper while still coupling callers to internals. Cut the barrel down to the public types and
  constants.
- **Container cycles disappear on their own** once services take `deps` instead of the container. Don't fix
  them separately first.
- **Shared stores.** A store several modules use may stay in the composition root, but every consumer
  receives it typed as a port.
- **Never regenerate the baseline to make a red check green.** It records new violations as "known".
