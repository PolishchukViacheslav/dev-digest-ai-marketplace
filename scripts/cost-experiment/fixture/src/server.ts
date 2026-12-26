import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { TaskStore } from './tasks.js';

const store = new TaskStore();

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/tasks') return send(res, 200, store.list());
  if (req.method === 'POST' && url.pathname === '/tasks') {
    const body = (await readJson(req)) as { title?: unknown };
    if (typeof body.title !== 'string' || body.title.trim() === '') return send(res, 400, { error: 'title is required' });
    return send(res, 201, store.create(body.title.trim()));
  }
  const complete = /^\/tasks\/(\d+)\/complete$/.exec(url.pathname);
  if (req.method === 'POST' && complete) {
    const task = store.complete(Number(complete[1]));
    return task ? send(res, 200, task) : send(res, 404, { error: 'not found' });
  }
  return send(res, 404, { error: 'not found' });
});
