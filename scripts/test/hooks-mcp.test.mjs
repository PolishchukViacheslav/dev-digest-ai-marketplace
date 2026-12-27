// Hook and MCP server details in the index: config facts plus what metadata.permissions declares (docs/SITE-SPEC.md §5.1).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCatalog } from '../lib/catalog.mjs';
import { checkDeclarations, matchersOf, permissionDeclarations, sideEffectsFor } from '../lib/hooks-mcp.mjs';
import { GUARD_SIDE_EFFECTS, TICKETS_AUTH, TICKETS_DATA, tempRepo, writeDeclaredFixture } from './fixture.mjs';

const NOW = new Date('2026-12-27T00:00:00Z');
const ENV = { REPO_URL: 'https://github.com/fixture-org/fixture-marketplace' };

describe('buildCatalog on a plugin with one declared hook and one declared MCP server', () => {
  let root;
  let result;
  let warnings;

  before(() => {
    root = tempRepo();
    writeDeclaredFixture(root);
    warnings = [];
    result = buildCatalog({ root, env: ENV, now: NOW, warn: (message) => warnings.push(message) });
  });

  after(() => fs.rmSync(root, { recursive: true, force: true }));

  it('gives the hook its event, matcher and command from hooks.json and side effects from the declaration', () => {
    const hook = result.index.artifacts.find((a) => a.id === 'hook:guarded-tools:PreToolUse');
    // Expected: one handler with the config facts and the declared side effects.
    assert.equal(hook.hook.event, 'PreToolUse');
    assert.equal(hook.hook.source, 'plugins/guarded-tools/hooks/hooks.json');
    assert.deepEqual(hook.hook.handlers, [{
      matcher: 'Bash',
      type: 'command',
      command: '${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh',
      timeout: 10,
      sideEffects: GUARD_SIDE_EFFECTS,
    }]);
    // Expected: side effects are searchable.
    assert.ok(hook.searchText.includes('deny list'));
  });

  it('gives the MCP server its transport and URL from .mcp.json and auth, data accessed and tools from the declaration', () => {
    const server = result.index.artifacts.find((a) => a.id === 'mcp:guarded-tools:tickets');
    // Expected: HTTP transport with the URL and no command.
    assert.equal(server.mcp.transport, 'http');
    assert.equal(server.mcp.url, 'https://mcp.example.invalid/tickets');
    assert.equal(server.mcp.command, null);
    // Expected: the declared texts and tool list.
    assert.equal(server.mcp.auth, TICKETS_AUTH);
    assert.equal(server.mcp.dataAccessed, TICKETS_DATA);
    assert.deepEqual(server.mcp.tools, ['search_tickets', 'get_ticket']);
    // Expected: the config's header name is kept as a credential reference, its value never.
    assert.equal(server.mcp.credentials, 'headers: Authorization');
    assert.ok(!JSON.stringify(result.index).includes('tickets-secret-789'));
  });

  it('reports no warnings when everything is declared', () => {
    // Expected: a fully declared plugin builds without warnings.
    assert.deepEqual(warnings, []);
    assert.deepEqual(result.stats.counts, { plugin: 1, skill: 0, agent: 0, command: 0, hook: 1, mcp: 1 });
  });
});

describe('hooks-mcp helpers', () => {
  it('normalises declarations and reports shape problems', () => {
    const declarations = permissionDeclarations({
      hooks: [{ event: ' Stop ', sideEffects: ' writes a summary ' }, 'not an object'],
      mcp: { server: 'x' },
    });
    // Expected: trimmed text, missing matcher as null, one problem per malformed field.
    assert.deepEqual(declarations.hooks, [{ position: 0, event: 'Stop', matcher: null, sideEffects: 'writes a summary' }]);
    assert.deepEqual(declarations.mcp, []);
    assert.deepEqual(declarations.problems, [
      'metadata.permissions.hooks[1] must be an object',
      'metadata.permissions.mcp must be an array',
    ]);
  });

  it('prefers the entry with the exact matcher, then the entry for the whole event', () => {
    const hooks = [
      { event: 'PostToolUse', matcher: null, sideEffects: 'formats files' },
      { event: 'PostToolUse', matcher: 'Bash', sideEffects: 'appends to a log' },
    ];
    // Expected: Bash gets its own entry, any other matcher falls back to the event entry, other events get null.
    assert.equal(sideEffectsFor(hooks, 'PostToolUse', 'Bash'), 'appends to a log');
    assert.equal(sideEffectsFor(hooks, 'PostToolUse', 'Edit|Write'), 'formats files');
    assert.equal(sideEffectsFor(hooks, 'Stop', null), null);
    assert.deepEqual(matchersOf([]), [null]);
  });

  it('checks every handler matcher against the declarations', () => {
    const events = new Map([['PostToolUse', { handlers: [{ matcher: 'Edit' }, { matcher: 'Bash' }] }]]);
    const declarations = permissionDeclarations({ hooks: [{ event: 'PostToolUse', matcher: 'Edit', sideEffects: 'formats' }] });
    const errors = checkDeclarations({ events, servers: new Map(), declarations });
    // Expected: the Bash handler is not covered by the Edit-only entry.
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^hook PostToolUse \(matcher "Bash"\) is not declared/);
  });
});
