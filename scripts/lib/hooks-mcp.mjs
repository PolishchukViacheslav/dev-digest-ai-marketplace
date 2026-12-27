// Hooks and MCP servers of a plugin: where Claude Code reads them from, and what plugin.json declares about them
// in `metadata.permissions.hooks` / `metadata.permissions.mcp` (docs/PLUGIN-GUIDELINES.md#hooks-and-mcp-servers).
// Shared by the index builder (scripts/lib/catalog.mjs) and the validator (scripts/validate-marketplace.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { str } from './frontmatter.mjs';

export const HOOKS_FILE = path.join('hooks', 'hooks.json');
export const MCP_FILE = '.mcp.json';

const asArray = (value) => (value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]);
const isFile = (target) => fs.existsSync(target) && fs.statSync(target).isFile();
const isMap = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function timeoutOf(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

/**
 * JSON config sources of one kind: the default file plus a manifest field (path, inline object, or an array of both).
 * `rel(fullPath)` formats a path for messages and records; `report(message)` receives every problem.
 * Returns `[{ rel, data }]`; unreadable or invalid files are reported and left out.
 */
export function configSources({ dir, defaultFile, declared, kind, rel, report, label }) {
  const sources = [];
  const defaultPath = path.join(dir, defaultFile);
  const manifestRel = rel(path.join(dir, '.claude-plugin', 'plugin.json'));
  const load = (full) => {
    try {
      sources.push({ rel: rel(full), data: JSON.parse(fs.readFileSync(full, 'utf8')) });
    } catch (error) {
      report(`${label}: invalid ${kind} config ${rel(full)} (${error.message})`);
    }
  };
  if (isFile(defaultPath)) load(defaultPath);
  for (const item of asArray(declared)) {
    if (typeof item === 'string') {
      if (!item.toLowerCase().endsWith('.json')) {
        report(`${label}: ${kind} source "${item}" is not a JSON file`);
        continue;
      }
      const full = path.resolve(dir, item);
      if (full !== dir && !full.startsWith(dir + path.sep)) {
        report(`${label}: path "${item}" points outside the plugin`);
        continue;
      }
      if (full === defaultPath) continue;
      if (isFile(full)) load(full);
      else report(`${label}: ${kind} config "${item}" not found`);
    } else if (isMap(item)) {
      sources.push({ rel: manifestRel, data: item });
    }
  }
  return sources;
}

/**
 * Hook events from config sources, accepting `{ "hooks": { <event>: [...] } }` and a bare event map.
 * Returns Map<event, { sources: string[], description: string | null,
 *                      handlers: Array<{ matcher, type, command, timeout }> }>.
 */
export function hookEvents(sources, { report, label }) {
  const events = new Map();
  for (const { rel, data } of sources) {
    const map = isMap(data?.hooks) ? data.hooks : data;
    if (!isMap(map)) {
      report(`${label}: ${rel} has no hooks map`);
      continue;
    }
    for (const [event, groups] of Object.entries(map)) {
      if (!Array.isArray(groups)) continue;
      const record = events.get(event) ?? { sources: [], handlers: [], description: null };
      if (!record.sources.includes(rel)) record.sources.push(rel);
      if (!record.description && typeof data.description === 'string') record.description = data.description.trim() || null;
      for (const group of groups) {
        const matcher = str(group?.matcher);
        for (const hook of asArray(group?.hooks)) {
          if (!isMap(hook)) continue;
          record.handlers.push({
            matcher,
            type: str(hook.type) ?? 'command',
            command: str(hook.command) ?? str(hook.url) ?? str(hook.prompt) ?? null,
            timeout: timeoutOf(hook.timeout),
          });
        }
      }
      events.set(event, record);
    }
  }
  return events;
}

/** Matchers used by an event's handlers; `[null]` when no handler names one (the event matches everything). */
export function matchersOf(handlers) {
  const matchers = [...new Set(handlers.map((handler) => handler.matcher))];
  return matchers.length ? matchers : [null];
}

/**
 * MCP servers from config sources, accepting `{ "mcpServers": { … } }` and a bare server map.
 * Returns Map<server, { rel, config }>; a later source overrides an earlier one, as in Claude Code.
 */
export function mcpServers(sources, { report, label }) {
  const servers = new Map();
  for (const { rel, data } of sources) {
    const map = isMap(data?.mcpServers) ? data.mcpServers : data;
    if (!isMap(map)) {
      report(`${label}: ${rel} has no MCP server map`);
      continue;
    }
    for (const [server, config] of Object.entries(map)) {
      if (isMap(config)) servers.set(server, { rel, config });
    }
  }
  return servers;
}

/**
 * `metadata.permissions.hooks` and `metadata.permissions.mcp`, normalised. Text fields are trimmed strings or null.
 * `problems` lists shape errors (not an array, an entry that is not an object, tools that are not strings).
 */
export function permissionDeclarations(permissions) {
  const problems = [];
  const read = (field, normalise) => {
    const value = isMap(permissions) ? permissions[field] : undefined;
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
      problems.push(`metadata.permissions.${field} must be an array`);
      return [];
    }
    return value.flatMap((entry, position) => {
      if (!isMap(entry)) {
        problems.push(`metadata.permissions.${field}[${position}] must be an object`);
        return [];
      }
      return [{ position, ...normalise(entry, position) }];
    });
  };
  const hooks = read('hooks', (entry) => ({
    event: str(entry.event),
    matcher: str(entry.matcher),
    sideEffects: str(entry.sideEffects),
  }));
  const mcp = read('mcp', (entry, position) => {
    let tools = [];
    if (entry.tools !== undefined && entry.tools !== null) {
      if (Array.isArray(entry.tools) && entry.tools.every((tool) => typeof tool === 'string')) {
        tools = entry.tools.map((tool) => tool.trim()).filter(Boolean);
      } else {
        problems.push(`metadata.permissions.mcp[${position}].tools must be a list of tool names`);
      }
    }
    return { server: str(entry.server), auth: str(entry.auth), dataAccessed: str(entry.dataAccessed), tools };
  });
  return { hooks, mcp, problems };
}

/** Declared side effects of one handler: the entry with its exact matcher, else the entry for the whole event. */
export function sideEffectsFor(declarations, event, matcher) {
  const forEvent = declarations.filter((entry) => entry.event === event);
  const exact = matcher === null ? undefined : forEvent.find((entry) => entry.matcher === matcher);
  const whole = forEvent.find((entry) => entry.matcher === null);
  return exact?.sideEffects ?? whole?.sideEffects ?? null;
}

/** The declaration of one MCP server, or null. */
export function mcpDeclarationFor(declarations, server) {
  return declarations.find((entry) => entry.server === server) ?? null;
}

/**
 * Policy check: every hook handler and MCP server is declared with the required text, and every declaration names
 * something the plugin really has. Returns error messages (without the plugin prefix).
 */
export function checkDeclarations({ events, servers, declarations }) {
  const errors = [...declarations.problems];
  const hint = 'see docs/PLUGIN-GUIDELINES.md#hooks-and-mcp-servers';
  const seenHooks = new Set();
  for (const entry of declarations.hooks) {
    const where = `metadata.permissions.hooks[${entry.position}]`;
    if (!entry.event) {
      errors.push(`${where} has no event`);
      continue;
    }
    const key = `${entry.event}\u0000${entry.matcher ?? ''}`;
    if (seenHooks.has(key)) errors.push(`${where}: ${entry.event}${entry.matcher ? ` (matcher "${entry.matcher}")` : ''} is declared twice`);
    seenHooks.add(key);
    const record = events.get(entry.event);
    if (!record) {
      errors.push(`${where} names hook event "${entry.event}", but the plugin has no ${entry.event} hook`);
      continue;
    }
    if (entry.matcher !== null && !record.handlers.some((handler) => handler.matcher === entry.matcher)) {
      errors.push(`${where} names matcher "${entry.matcher}", which no ${entry.event} handler uses`);
    }
    if (!entry.sideEffects) errors.push(`${where} (${entry.event}) needs a non-empty sideEffects: what the hook changes or sends`);
  }
  for (const [event, record] of events) {
    for (const matcher of matchersOf(record.handlers)) {
      const covered = declarations.hooks.some((entry) => entry.event === event && (entry.matcher === null || entry.matcher === matcher));
      if (!covered) {
        const what = matcher === null ? `hook ${event}` : `hook ${event} (matcher "${matcher}")`;
        errors.push(`${what} is not declared in metadata.permissions.hooks; add { "event": "${event}"${matcher === null ? '' : `, "matcher": "${matcher}"`}, "sideEffects": "…" } (${hint})`);
      }
    }
  }
  const seenServers = new Set();
  for (const entry of declarations.mcp) {
    const where = `metadata.permissions.mcp[${entry.position}]`;
    if (!entry.server) {
      errors.push(`${where} has no server`);
      continue;
    }
    if (seenServers.has(entry.server)) errors.push(`${where}: MCP server "${entry.server}" is declared twice`);
    seenServers.add(entry.server);
    if (!servers.has(entry.server)) {
      errors.push(`${where} names MCP server "${entry.server}", but the plugin has no such server`);
      continue;
    }
    if (!entry.auth) errors.push(`${where} ("${entry.server}") needs a non-empty auth: none, the environment variable names, or OAuth`);
    if (!entry.dataAccessed) errors.push(`${where} ("${entry.server}") needs a non-empty dataAccessed: what data the server reads or writes`);
  }
  for (const server of servers.keys()) {
    if (!declarations.mcp.some((entry) => entry.server === server)) {
      errors.push(`MCP server "${server}" is not declared in metadata.permissions.mcp; add { "server": "${server}", "auth": "…", "dataAccessed": "…" } (${hint})`);
    }
  }
  return errors;
}
