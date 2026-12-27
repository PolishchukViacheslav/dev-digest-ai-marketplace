// Unit tests for scripts/validate-marketplace.mjs. Each test builds a throw-away marketplace in a temp dir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { validate } from './validate-marketplace.mjs';

const README = ['Use case', 'Components', 'Requirements', 'Installation', 'Quick start', 'Verification', 'Support']
  .map((s) => `## ${s}\n\ntext\n`)
  .join('\n');

function write(root, rel, content) {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}

function plugin(root, name, { version = '1.0.0', deps = [], files = {}, permissions = {}, manifest = {} } = {}) {
  write(root, `plugins/${name}/.claude-plugin/plugin.json`, {
    name,
    version,
    description: `${name} plugin`,
    author: { name: 'AI Engineering' },
    license: 'MIT',
    keywords: ['test'],
    dependencies: deps,
    metadata: { owner: 'team', support: 'https://example.com', status: 'approved', permissions: { network: 'none', secrets: [], ...permissions } },
    ...manifest,
  });
  write(root, `plugins/${name}/README.md`, `# ${name}\n\n${README}`);
  write(root, `plugins/${name}/CHANGELOG.md`, `# Changelog\n\n## [${version}] - 2026-12-27\n\n### Added\n- first\n`);
  write(root, `plugins/${name}/COMPATIBILITY.md`, '# Compatibility\n');
  write(root, `plugins/${name}/skills/do-thing/SKILL.md`, '---\nname: do-thing\ndescription: Does the thing.\n---\n\n# Do thing\n\n## When to use\n\n- "do the thing"\n');
  write(root, `plugins/${name}/agents/helper.md`, '---\nname: helper\ndescription: Helps.\ntools: Read, Grep\n---\n\nRole.\n');
  write(root, `plugins/${name}/evals/smoke/prompt.md`, '---\ntags: [smoke]\n---\nDo the thing.\n');
  write(root, `plugins/${name}/evals/smoke/graders/g.md`, '---\ntype: llm\n---\nPASS if done.\n');
  write(root, `plugins/${name}/evals/negative/prompt.md`, '---\ntags: [negative]\n---\nUnrelated.\n');
  write(root, `plugins/${name}/evals/negative/graders/g.md`, '---\ntype: tool_used\ntool: Skill\nmin: 0\nmax: 0\n---\n');
  for (const [rel, content] of Object.entries(files)) write(root, `plugins/${name}/${rel}`, content);
}

function marketplace(names, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mp-'));
  write(root, '.claude-plugin/marketplace.json', {
    name: 'test-marketplace',
    description: 'test',
    owner: { name: 'AI Engineering' },
    plugins: names.map((n) => ({ name: n, source: `./plugins/${n}`, ...(extra[n] ?? {}) })),
  });
  return root;
}

test('a well-formed marketplace passes', (t) => {
  const root = marketplace(['alpha', 'beta']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha');
  plugin(root, 'beta', { deps: [{ name: 'alpha', version: '^1.0.0' }], files: { 'agents/helper.md': '---\nname: helper\ndescription: Uses alpha:do-thing.\ntools: Read\n---\nUse `alpha:do-thing`.\n' } });
  const r = validate({ root });
  // Expect no errors and both plugins checked.
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.plugins, ['alpha', 'beta']);
});

test('version in the marketplace entry and a name mismatch are rejected', (t) => {
  const root = marketplace(['alpha'], { alpha: { version: '1.0.0' } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha');
  write(root, 'plugins/alpha/.claude-plugin/plugin.json', { name: 'other', version: '1.0.0', description: 'x', author: { name: 'a' }, license: 'MIT', keywords: ['x'], metadata: { owner: 'o', support: 's', status: 'approved', permissions: { secrets: [] } } });
  const r = validate({ root });
  // Expect both the duplicated version and the name mismatch to be reported.
  assert.ok(r.errors.some((e) => e.includes('do not set version')));
  assert.ok(r.errors.some((e) => e.includes('must equal the directory')));
});

test('secrets, absolute paths and outside links are rejected', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', {
    files: {
      'skills/do-thing/references/notes.md': 'token = "abcdefghijklmnopqrstuvwxyz123456"\nsee /Users/someone/project\n[x](../../../../other/file.md)\n',
    },
  });
  const r = validate({ root });
  // Expect one error per policy violation in the reference file.
  assert.ok(r.errors.some((e) => e.includes('literal credential')));
  assert.ok(r.errors.some((e) => e.includes('absolute user path')));
  assert.ok(r.errors.some((e) => e.includes('points outside the plugin')));
});

test('missing README sections, changelog entry and eval tags are reported', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', {
    version: '1.1.0',
    files: {
      'README.md': '# alpha\n\n## Use case\n',
      'CHANGELOG.md': '## [1.0.0] - 2026-12-27\n',
      'evals/negative/prompt.md': '---\ntags: [other]\n---\nx\n',
    },
  });
  const r = validate({ root });
  // Expect the README, changelog and negative-tag rules to fire.
  assert.ok(r.errors.some((e) => e.includes('missing "## Support"')));
  assert.ok(r.errors.some((e) => e.includes('no "## [1.1.0]" entry')));
  assert.ok(r.errors.some((e) => e.includes('tagged "negative"')));
});

test('unknown dependency, cycle and non-namespaced dispatch are reported', (t) => {
  const root = marketplace(['alpha', 'beta']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', { deps: [{ name: 'beta', version: '^1.0.0' }, { name: 'ghost', version: '^1.0.0' }] });
  plugin(root, 'beta', { deps: [{ name: 'alpha', version: '^1.0.0' }], files: { 'skills/do-thing/SKILL.md': '---\nname: do-thing\ndescription: d\n---\n# T\n\n## When to use\n\nsubagent_type: "helper"\n' } });
  const r = validate({ root });
  // Expect the unknown dependency, the cycle and the bare dispatch of alpha's agent.
  assert.ok(r.errors.some((e) => e.includes('"ghost" is not a plugin')));
  assert.ok(r.errors.some((e) => e.startsWith('dependency cycle')));
  assert.ok(r.errors.some((e) => e.includes('without its namespace')));
});

test('non-English text anywhere in the repository is rejected', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha');
  write(root, 'docs/notes.md', '\u041f\u0440\u0438\u0432\u0456\u0442\n'); // a Ukrainian greeting
  const r = validate({ root });
  // Expect the docs file with Cyrillic text to be reported with its line number.
  assert.ok(r.errors.some((e) => e.startsWith('docs/notes.md:1')));
});

test('a changed plugin must bump its version and ship a matching eval report', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha');
  const g = (args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  g(['init', '-q', '-b', 'main']);
  g(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'add', '.']);
  g(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'base']);
  g(['tag', 'base']);
  write(root, 'plugins/alpha/skills/do-thing/SKILL.md', '---\nname: do-thing\ndescription: Does it better.\n---\n\n# Do thing\n\n## When to use\n\n- "x"\n');
  g(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qam', 'change']);
  let r = validate({ root, base: 'base' });
  // Expect the missing bump to be reported.
  assert.ok(r.errors.some((e) => e.includes('version is still 1.0.0')));

  plugin(root, 'alpha', { version: '1.0.1' });
  write(root, 'plugins/alpha/skills/do-thing/SKILL.md', '---\nname: do-thing\ndescription: Does it better.\n---\n\n# Do thing\n\n## When to use\n\n- "x"\n');
  g(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qam', 'bump']);
  r = validate({ root, base: 'base' });
  // Expect the bump to be accepted but the eval report to be required.
  assert.ok(r.errors.some((e) => e.includes('needs evals/REPORT.md')));

  write(root, 'plugins/alpha/evals/REPORT.md', '---\nplugin: alpha\nversion: 1.0.1\ncases: 2\npassed: 2\npartial: false\n---\n# Report\n');
  r = validate({ root, base: 'base' });
  // Expect a clean result once the report matches the new version.
  assert.deepEqual(r.errors, []);
});

// Hooks and MCP servers (docs/PLUGIN-GUIDELINES.md#hooks-and-mcp-servers).
const HOOKS_JSON = {
  hooks: {
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh' }] }],
    SessionStart: [{ hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/scripts/banner.sh' }] }],
  },
};
const MCP_JSON = { mcpServers: { tickets: { type: 'http', url: 'https://mcp.example.invalid/tickets' } } };
const DECLARED = {
  hooks: [
    { event: 'PreToolUse', matcher: 'Bash', sideEffects: 'blocks commands on the deny list; writes nothing' },
    { event: 'SessionStart', sideEffects: 'prints a banner; writes nothing' },
  ],
  mcp: [{ server: 'tickets', auth: 'OAuth (browser sign-in)', dataAccessed: 'reads tickets of one project', tools: ['search_tickets'] }],
};

test('hooks and MCP servers declared in metadata.permissions pass', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', { permissions: DECLARED, files: { 'hooks/hooks.json': HOOKS_JSON, '.mcp.json': MCP_JSON } });
  const r = validate({ root });
  // Expect no errors: every hook event and the server have an entry with the required text.
  assert.deepEqual(r.errors, []);
});

test('an undeclared hook event or MCP server is rejected, from config files and from inline plugin.json', (t) => {
  const root = marketplace(['alpha', 'beta']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', { files: { 'hooks/hooks.json': HOOKS_JSON, '.mcp.json': MCP_JSON } });
  plugin(root, 'beta', { manifest: { hooks: { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'true' }] }] } }, mcpServers: { docs: { command: 'node', args: ['server.js'] } } } });
  const r = validate({ root });
  // Expect one error per undeclared handler and server, in both plugins.
  assert.ok(r.errors.some((e) => e.startsWith('plugins/alpha: hook PreToolUse (matcher "Bash") is not declared in metadata.permissions.hooks')));
  assert.ok(r.errors.some((e) => e.startsWith('plugins/alpha: hook SessionStart is not declared')));
  assert.ok(r.errors.some((e) => e.startsWith('plugins/alpha: MCP server "tickets" is not declared in metadata.permissions.mcp')));
  assert.ok(r.errors.some((e) => e.startsWith('plugins/beta: hook Stop is not declared')));
  assert.ok(r.errors.some((e) => e.startsWith('plugins/beta: MCP server "docs" is not declared')));
});

test('empty sideEffects, auth or dataAccessed are rejected', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', {
    permissions: {
      hooks: [{ event: 'PreToolUse', matcher: 'Bash', sideEffects: ' ' }, { event: 'SessionStart', sideEffects: 'prints a banner' }],
      mcp: [{ server: 'tickets', auth: '', tools: 'search_tickets' }],
    },
    files: { 'hooks/hooks.json': HOOKS_JSON, '.mcp.json': MCP_JSON },
  });
  const r = validate({ root });
  // Expect the blank side effects, the missing auth and data accessed, and the malformed tools to be reported.
  assert.ok(r.errors.some((e) => e.includes('metadata.permissions.hooks[0] (PreToolUse) needs a non-empty sideEffects')));
  assert.ok(r.errors.some((e) => e.includes('metadata.permissions.mcp[0] ("tickets") needs a non-empty auth')));
  assert.ok(r.errors.some((e) => e.includes('metadata.permissions.mcp[0] ("tickets") needs a non-empty dataAccessed')));
  assert.ok(r.errors.some((e) => e.includes('metadata.permissions.mcp[0].tools must be a list of tool names')));
  // Expect no "not declared" error: the entries exist, only their text is missing.
  assert.ok(!r.errors.some((e) => e.includes('is not declared')));
});

test('declarations for a hook event, matcher or MCP server the plugin does not have are rejected', (t) => {
  const root = marketplace(['alpha', 'beta']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', {
    permissions: {
      ...DECLARED,
      hooks: [...DECLARED.hooks, { event: 'PreToolUse', matcher: 'Edit', sideEffects: 'x' }],
      mcp: [...DECLARED.mcp, { server: 'ghost', auth: 'none', dataAccessed: 'nothing' }],
    },
    files: { 'hooks/hooks.json': HOOKS_JSON, '.mcp.json': MCP_JSON },
  });
  plugin(root, 'beta', { permissions: { hooks: [{ event: 'Stop', sideEffects: 'writes a summary' }] } });
  const r = validate({ root });
  // Expect the unknown matcher, the unknown server and the event of a plugin without hooks to be reported.
  assert.ok(r.errors.some((e) => e === 'plugins/alpha: metadata.permissions.hooks[2] names matcher "Edit", which no PreToolUse handler uses'));
  assert.ok(r.errors.some((e) => e === 'plugins/alpha: metadata.permissions.mcp[1] names MCP server "ghost", but the plugin has no such server'));
  assert.ok(r.errors.some((e) => e === 'plugins/beta: metadata.permissions.hooks[0] names hook event "Stop", but the plugin has no Stop hook'));
  assert.equal(r.errors.length, 3);
});

test('an invalid hooks.json or .mcp.json is reported', (t) => {
  const root = marketplace(['alpha']);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  plugin(root, 'alpha', { files: { 'hooks/hooks.json': '{ "hooks": ', '.mcp.json': '[1, 2]' } });
  const r = validate({ root });
  // Expect a parse error for hooks.json and a shape error for .mcp.json.
  assert.ok(r.errors.some((e) => e.startsWith('plugins/alpha: invalid hooks config plugins/alpha/hooks/hooks.json')));
  assert.ok(r.errors.some((e) => e === 'plugins/alpha: plugins/alpha/.mcp.json has no MCP server map'));
});
