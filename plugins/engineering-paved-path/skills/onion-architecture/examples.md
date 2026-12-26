# Examples — Onion Architecture in a TypeScript backend

Read when writing a module, service or store, or when fixing a layering error. The examples use Fastify,
Drizzle and Zod; the shapes carry over to Express, Prisma or another validator. File paths assume
`src/modules/<name>/` — map them to the repository's own layout.

## Contents
1. Canonical module: ports → service → store + mapper → wiring → routes
2. Transactions (R5)
3. Testing by ring (R11)
4. Common bad → good pairs

---

## 1. Canonical module (`modules/projects`)

### `ports.ts` — what the use cases need. Owned by the core, implemented outside (R3, R4)

```ts
import type { Project } from '../../contracts/project.js';

export interface NewProject {
  tenantId: string;
  name: string;
  slug: string;
  createdBy: string;
}

/** Persistence port for projects. Every read is tenant-scoped. */
export interface ProjectStore {
  findBySlug(tenantId: string, slug: string): Promise<Project | undefined>;
  list(tenantId: string): Promise<Project[]>;
  getById(tenantId: string, id: string): Promise<Project | undefined>;
  insert(input: NewProject): Promise<Project>;
  markArchived(id: string, at: Date): Promise<void>;
}
```

Ports speak the core's language (`Project`, `NewProject`), not the ORM's, and expose only what the use
cases call — they are shaped by the core's needs, not by the table.

### `modules/_shared/ports.ts` — server-internal ports several modules share (create on first use)

```ts
export interface JobQueue {
  register(kind: string, handler: (payload: unknown, ctx: { jobId: string }) => Promise<void>): void;
  enqueue(tenantId: string, kind: string, payload: unknown): Promise<{ id: string }>;
}

export interface Clock {
  now(): Date;
}
```

### `service.ts` — use cases; sees only ports, domain and the shared kernel (R3, R6)

```ts
import { z } from 'zod';
import type { Project } from '../../contracts/project.js';
import { NotFoundError } from '../../shared/errors.js';
import type { Clock, JobQueue } from '../_shared/ports.js';
import type { ProjectStore } from './ports.js';
import { toSlug } from './helpers.js';
import { EXPORT_JOB_KIND } from './constants.js';

const ExportJobPayload = z.object({ projectId: z.string().uuid() });

export interface ProjectServiceDeps {
  projects: ProjectStore;
  jobs: JobQueue;
  clock: Clock;
}

export class ProjectService {
  constructor(private readonly deps: ProjectServiceDeps) {
    // A job handler is a driving adapter: parse first (R6). Old queued payloads may carry anything.
    deps.jobs.register(EXPORT_JOB_KIND, (raw) => this.runExport(ExportJobPayload.parse(raw)));
  }

  async create(tenantId: string, userId: string, name: string): Promise<{ project: Project; created: boolean }> {
    const slug = toSlug(name); // domain rule
    const existing = await this.deps.projects.findBySlug(tenantId, slug);
    if (existing) return { project: existing, created: false };

    const project = await this.deps.projects.insert({ tenantId, name, slug, createdBy: userId });
    await this.deps.jobs.enqueue(tenantId, EXPORT_JOB_KIND, { projectId: project.id });
    return { project, created: true };
  }

  async archive(tenantId: string, id: string): Promise<void> {
    const project = await this.deps.projects.getById(tenantId, id);
    if (!project) throw new NotFoundError('Project not found');
    await this.deps.projects.markArchived(id, this.deps.clock.now());
  }

  private async runExport({ projectId }: z.infer<typeof ExportJobPayload>): Promise<void> {
    // …talks to the outside world only through ports
  }
}
```

Lazily created resources (an API client that needs a token, an LLM client per model) become factory deps:
`getBilling: () => Promise<BillingClient>`.

### `mapper.ts` + `repository.ts` — the only files that see the ORM (R4)

```ts
// mapper.ts
import type { Project } from '../../contracts/project.js';
import type * as t from '../../db/schema.js';

export type ProjectRow = typeof t.projects.$inferSelect;

export function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    tenant_id: row.tenantId,
    name: row.name,
    slug: row.slug,
    archived_at: row.archivedAt?.toISOString() ?? null,
    created_by: row.createdBy,
  };
}
```

```ts
// repository.ts
import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { NewProject, ProjectStore } from './ports.js';
import { toProject } from './mapper.js';

export class DrizzleProjectStore implements ProjectStore {
  constructor(private readonly db: Db) {}

  async list(tenantId: string) {
    const rows = await this.db.select().from(t.projects).where(eq(t.projects.tenantId, tenantId));
    return rows.map(toProject); // rows never leave this file
  }

  async getById(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(t.projects)
      .where(and(eq(t.projects.tenantId, tenantId), eq(t.projects.id, id)));
    return row && toProject(row);
  }
  // …findBySlug / insert / markArchived the same way
}
```

### `wiring.ts` — the module's composition root

```ts
import type { Container } from '../../platform/container.js';
import { ProjectService } from './service.js';
import { DrizzleProjectStore } from './repository.js';

/** The only place that knows both the service and its concrete stores. */
export function createProjectService(c: Container): ProjectService {
  return new ProjectService({ projects: new DrizzleProjectStore(c.db), jobs: c.jobs, clock: c.clock });
}
```

A store used by several modules can stay a container getter; each consumer still receives it typed as a
port through its own `wiring.ts`.

### `routes.ts` — driving adapter (R2)

```ts
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getRequestContext } from '../_shared/context.js';
import { createProjectService } from './wiring.js';

const CreateProjectBody = z.object({ name: z.string().min(1).max(120) });
const IdParams = z.object({ id: z.string().uuid() });

export default async function projectRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = createProjectService(app.container);

  app.post('/projects', { schema: { body: CreateProjectBody } }, async (req, reply) => {
    const { tenantId, userId } = await getRequestContext(req);
    const { project, created } = await service.create(tenantId, userId, req.body.name);
    reply.status(created ? 201 : 200);
    return project;
  });

  app.post('/projects/:id/archive', { schema: { params: IdParams } }, async (req, reply) => {
    const { tenantId } = await getRequestContext(req);
    await service.archive(tenantId, req.params.id);
    reply.status(204);
  });
}
```

---

## 2. Transactions (R5) — the use case owns the boundary, infrastructure owns the ORM

```ts
// ports.ts
export interface OrderStores { orders: OrderStore; lines: OrderLineStore }
export interface OrderUnitOfWork {
  run<T>(work: (stores: OrderStores) => Promise<T>): Promise<T>;
}

// service.ts — decides WHAT is atomic, knows nothing about the ORM
await this.deps.uow.run(async ({ orders, lines }) => {
  const order = await orders.insert(draft);
  await lines.insertMany(order.id, draft.lines);
});

// repository.ts — the only place that sees the ORM's transaction type
type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export class DrizzleOrderStore implements OrderStore {
  constructor(private readonly db: DbOrTx) {}
  // …
}

export class DrizzleOrderUnitOfWork implements OrderUnitOfWork {
  constructor(private readonly db: Db) {}
  run<T>(work: (stores: OrderStores) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) =>
      work({ orders: new DrizzleOrderStore(tx), lines: new DrizzleOrderLineStore(tx) }),
    );
  }
}
```

Stores built on `tx` make "every query inside the transaction goes through `tx`" true by construction.
For a fake in tests, `run: (work) => work(inMemoryStores)` is enough.

---

## 3. Testing by ring (R11)

```ts
// projects-service.test.ts — plain unit test, no database, no HTTP framework
import { describe, it, expect } from 'vitest';
import type { Project } from '../src/contracts/project.js';
import { ProjectService } from '../src/modules/projects/service.js';
import type { NewProject, ProjectStore } from '../src/modules/projects/ports.js';

class InMemoryProjectStore implements ProjectStore {
  rows: Project[] = [];
  private nextId = 1;
  async findBySlug(tenantId: string, slug: string) {
    return this.rows.find((p) => p.tenant_id === tenantId && p.slug === slug);
  }
  async insert(n: NewProject) {
    const project: Project = { id: `p${this.nextId++}`, tenant_id: n.tenantId, name: n.name, slug: n.slug,
      archived_at: null, created_by: n.createdBy };
    this.rows.push(project);
    return project;
  }
  // …remaining methods
}

describe('ProjectService.create', () => {
  it('dedupes by slug inside a tenant and enqueues one export', async () => {
    const enqueued: string[] = [];
    const jobs = { register: () => {}, enqueue: async (_t: string, kind: string) => (enqueued.push(kind), { id: 'j1' }) };
    const clock = { now: () => new Date('2026-01-01T00:00:00Z') };
    const svc = new ProjectService({ projects: new InMemoryProjectStore(), jobs, clock });

    const first = await svc.create('t1', 'u1', 'Billing Revamp');
    const second = await svc.create('t1', 'u1', 'billing revamp');

    // the first call creates the project
    expect(first.created).toBe(true);
    // the same name in the same tenant returns the existing project
    expect(second).toEqual({ project: first.project, created: false });
    // only the first call schedules an export
    expect(enqueued).toEqual(['export']);
  });
});
```

- Domain (`helpers.ts`, `domain.ts`): pure input → output tests.
- Store (`DrizzleProjectStore`): integration test on a real database (for example Testcontainers).
- Route: one `app.inject` smoke test per endpoint is enough once the service is covered.

---

## 4. Common bad → good pairs

| Rule | Bad | Good |
|---|---|---|
| R2 | A route handler selects the parent record with the ORM, calls a third-party API, then upserts rows itself. | A service method (`syncAndList(tenantId, id)`) with a store port and an API-client port; the route becomes context + one call. Fallback decisions ("serve cached data when the API is down") move into the service. |
| R3 | `constructor(private container: Container) { this.repo = new ProjectRepository(container.db) }` | `constructor(private readonly deps: ProjectServiceDeps)` + `wiring.ts` (section 1). |
| R4 | `export type ProjectRow = typeof t.projects.$inferSelect`, returned from the repository to the service. | The store returns `Project`; `ProjectRow` lives in `mapper.ts` and stays inside infrastructure. |
| R1 | `helpers.ts` imports the DB schema to type a `toDto(row)` function. | Move row → DTO functions to `mapper.ts`; keep only pure rules in `helpers.ts`. |
| R6 | `await this.runExport(payload as ExportJobPayload)` in a job handler. | `ExportJobPayload.parse(raw)` as the handler's first line. |
| R8 | `import { INDEX_JOB_KIND } from '../search/constants.js'` from another module's internals. | Constants that cross modules go to the shared kernel or the other module's public `types.ts`. |
| R7 | An adapter imports a constant from a feature module. | Pass it as a constructor option from the composition root, or move it to the adapter's own constants. |
| R3 | A service imports a concrete adapter class directly. | Declare the needed capability as a port (`SymbolExtractor`), implement it in the adapter, inject it through `wiring.ts`. |
