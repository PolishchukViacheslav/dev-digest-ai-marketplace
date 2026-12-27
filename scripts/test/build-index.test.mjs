import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCatalog, writeCatalog } from '../lib/catalog.mjs';
import { git, marketplace, tempRepo, write, writeFullFixture } from './fixture.mjs';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'build-index.mjs');
const NOW = new Date('2026-12-27T00:00:00Z');
const ENV = { REPO_URL: 'https://github.com/fixture-org/fixture-marketplace' };
const roots = [];

function repo() {
  const root = tempRepo();
  roots.push(root);
  return root;
}

function runCli(root) {
  return spawnSync(process.execPath, [CLI, '--root', root, '--out', path.join(root, 'out')], { encoding: 'utf8' });
}

after(() => {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

describe('buildCatalog on a full fixture marketplace', () => {
  let root;
  let result;
  let warnings;

  before(() => {
    root = repo();
    writeFullFixture(root);
    git(root, 'init', '-q');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'fixture');
    git(root, 'tag', 'base-skills--v1.2.0');
    git(root, 'tag', '-a', 'workflow--v2.0.0', '-m', 'workflow 2.0.0');
    warnings = [];
    result = buildCatalog({ root, env: ENV, now: NOW, warn: (message) => warnings.push(message) });
  });

  it('indexes every plugin and component with stable ids and the install command', () => {
    const { index } = result;
    // Expected: 2 plugins; 1 valid skill (broken one skipped), 2 agents, 1 command, 2 hook events, 1 MCP server.
    assert.deepEqual(index.plugins.map((p) => p.id), ['plugin:base-skills', 'plugin:workflow']);
    assert.deepEqual(index.artifacts.map((a) => a.id).sort(), [
      'agent:workflow:builder',
      'agent:workflow:reviewer',
      'command:workflow:plan',
      'hook:workflow:PostToolUse',
      'hook:workflow:SessionStart',
      'mcp:workflow:fixture-server',
      'skill:base-skills:typescript-expert',
    ]);
    // Expected: every record installs through its parent plugin.
    for (const record of [...index.plugins, ...index.artifacts]) {
      assert.equal(record.installCommand, `/plugin install ${record.plugin}@fixture-marketplace`);
    }
    assert.equal(index.plugins[1].cliInstallCommand, 'claude plugin install workflow@fixture-marketplace --scope project');
    assert.equal(index.schemaVersion, 2);
    assert.equal(index.generatedAt, NOW.toISOString());
  });

  it('reads skill triggers, scripts, references and body', () => {
    const skill = result.index.artifacts.find((a) => a.id === 'skill:base-skills:typescript-expert');
    // Expected: "When to use" list items without quotes, files relative to the skill directory.
    assert.deepEqual(skill.skill.triggers, ['Fix this generic constraint', 'Explain conditional types']);
    assert.deepEqual(skill.skill.scripts, ['scripts/check.py']);
    assert.deepEqual(skill.skill.references, ['references/generics.md']);
    assert.deepEqual(skill.skill.otherFiles, ['examples.md']);
    assert.deepEqual(skill.skill.allowedTools, ['Read', 'Grep']);
    assert.equal(skill.displayName, 'TypeScript Expert');
    assert.equal(skill.invocation, '/base-skills:typescript-expert');
    assert.equal(skill.bodyRef, 'bodies/skill__base-skills__typescript-expert.md');
    // Expected: the body is stored without frontmatter and is searchable as plain text.
    const body = result.bodies.get(skill.bodyRef);
    assert.ok(body.startsWith('# TypeScript Expert'));
    assert.ok(skill.searchText.includes('Prefer unknown'));
  });

  it('skips a component with broken frontmatter and reports a warning', () => {
    // Expected: one warning names the broken SKILL.md; the build still succeeds.
    assert.ok(warnings.some((w) => w.includes('broken-skill/SKILL.md') && w.includes('broken frontmatter')));
    assert.equal(result.index.warnings.length, warnings.length);
  });

  it('warns about hooks and MCP servers that metadata.permissions does not declare', () => {
    // Expected: one warning per undeclared hook event and per undeclared server; the build still succeeds.
    assert.ok(warnings.includes('hook:workflow:PostToolUse: side effects are not declared in metadata.permissions.hooks'));
    assert.ok(warnings.includes('hook:workflow:SessionStart: side effects are not declared in metadata.permissions.hooks'));
    assert.ok(warnings.includes('mcp:workflow:fixture-server: auth and data accessed are not declared in metadata.permissions.mcp'));
  });

  it('derives agent access mode from tools', () => {
    const reviewer = result.index.artifacts.find((a) => a.id === 'agent:workflow:reviewer');
    const builder = result.index.artifacts.find((a) => a.id === 'agent:workflow:builder');
    // Expected: read tools only → read-only; Edit present → read-write; Bash flagged as shell.
    assert.equal(reviewer.agent.accessMode, 'read-only');
    assert.deepEqual(reviewer.agent.tools, ['Read', 'Grep', 'Glob']);
    assert.equal(reviewer.agent.model, 'sonnet');
    assert.equal(reviewer.agent.role, 'You review plans and report gaps. You write nothing.');
    assert.equal(builder.agent.accessMode, 'read-write');
    assert.equal(builder.agent.runsShell, true);
  });

  it('reads hooks from hooks.json and inline plugin.json config', () => {
    const post = result.index.artifacts.find((a) => a.id === 'hook:workflow:PostToolUse');
    const start = result.index.artifacts.find((a) => a.id === 'hook:workflow:SessionStart');
    // Expected: event, matcher and command of each handler; no declaration → side effects null.
    assert.deepEqual(post.hook.handlers, [
      { matcher: 'Edit|Write', type: 'command', command: 'npm run fmt', timeout: 30, sideEffects: null },
    ]);
    assert.equal(post.hook.source, 'plugins/workflow/hooks/hooks.json');
    assert.equal(start.hook.source, 'plugins/workflow/.claude-plugin/plugin.json');
  });

  it('keeps MCP env and header names but never their values', () => {
    const server = result.index.artifacts.find((a) => a.id === 'mcp:workflow:fixture-server');
    // Expected: names only, stdio transport; nothing declared → auth, data accessed null and tools empty.
    assert.deepEqual(server.mcp.envKeys, ['FIXTURE_TOKEN']);
    assert.deepEqual(server.mcp.headerKeys, ['Authorization']);
    assert.equal(server.mcp.transport, 'stdio');
    assert.equal(server.mcp.credentials, 'env: FIXTURE_TOKEN; headers: Authorization');
    assert.equal(server.mcp.auth, null);
    assert.equal(server.mcp.dataAccessed, null);
    assert.deepEqual(server.mcp.tools, []);
    const serialized = JSON.stringify(result.index);
    assert.ok(!serialized.includes('super-secret-value-123'));
    assert.ok(!serialized.includes('header-secret-456'));
  });

  it('resolves dependencies and dependents', () => {
    const [base, workflow] = result.index.plugins;
    // Expected: ^1.0.0 is satisfied by 1.2.0; an unknown plugin stays unresolved with a warning.
    assert.deepEqual(workflow.dependencies[0], {
      name: 'base-skills', range: '^1.0.0', marketplace: null, inMarketplace: true, resolvedVersion: '1.2.0', satisfied: true,
    });
    assert.equal(workflow.dependencies[1].inMarketplace, false);
    assert.ok(warnings.some((w) => w.includes('"missing-plugin" is not in this marketplace')));
    assert.deepEqual(base.dependents, [{ name: 'workflow', range: '^1.0.0' }]);
  });

  it('reads metadata: owner, status, deprecation, permissions, last eval, compatibility, source commit', () => {
    const [base, workflow] = result.index.plugins;
    assert.equal(workflow.status, 'deprecated');
    assert.deepEqual(workflow.deprecation, { since: '2026-12-01', supportedUntil: '2027-03-01', replacement: 'base-skills' });
    assert.deepEqual(workflow.permissions.secrets, ['FIXTURE_TOKEN: read-only token']);
    assert.equal(workflow.backupOwner, 'Platform Team');
    // Expected: REPORT.md frontmatter for the current version.
    assert.equal(workflow.lastEval.passed, 5);
    assert.equal(workflow.lastEval.cases, 6);
    assert.equal(workflow.lastEval.isCurrent, true);
    assert.equal(base.lastEval, null);
    assert.equal(base.compatibility.label, 'Claude Code >=2.1.110');
    assert.equal(base.compatibility.bodyRef, 'bodies/plugin__base-skills__compatibility.md');
    // Expected: the exact commit that last touched the plugin directory.
    const head = git(root, 'rev-parse', 'HEAD');
    assert.equal(base.sourceCommit.sha, head);
    assert.equal(base.sourceCommit.url, `${ENV.REPO_URL}/commit/${head}`);
    assert.equal(result.index.marketplace.commit, head);
    assert.equal(base.components.skill, 1);
    assert.equal(workflow.components.agent, 2);
  });

  it('builds releases newest first with tag and SHA when the tag exists', () => {
    const { releases } = result.releases;
    // Expected: Unreleased skipped; 4 releases sorted by date desc.
    assert.deepEqual(releases.map((r) => r.id), ['workflow@2.0.0', 'base-skills@1.2.0', 'base-skills@1.0.0', 'workflow@1.0.0']);
    const head = git(root, 'rev-parse', 'HEAD');
    // Expected: lightweight and annotated tags both resolve to the commit SHA.
    assert.equal(releases[0].tag, 'workflow--v2.0.0');
    assert.equal(releases[0].sha, head);
    assert.equal(releases[1].tag, 'base-skills--v1.2.0');
    assert.equal(releases[1].sha, head);
    assert.equal(releases[2].tag, null);
    assert.equal(releases[2].sha, null);
    assert.equal(releases[0].summary, 'New plan format');
    assert.equal(releases[0].isCurrent, true);
    assert.ok(!releases[1].notes.includes('https://example.invalid/compare'));
  });

  it('counts kinds and statuses in stats', () => {
    // Expected: counts per kind and per status.
    assert.deepEqual(result.stats.counts, { plugin: 2, skill: 1, agent: 2, command: 1, hook: 2, mcp: 1 });
    assert.deepEqual(result.stats.statuses, { approved: 1, deprecated: 1 });
    assert.equal(result.stats.releases, 4);
  });

  it('writes an RSS 2.0 feed with one item per release', () => {
    // Expected: valid RSS root and 4 items with stable guids.
    assert.match(result.feed, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
    assert.equal(result.feed.match(/<item>/g).length, 4);
    assert.ok(result.feed.includes('<guid isPermaLink="false">workflow@2.0.0</guid>'));
    assert.ok(result.feed.includes('#/plugin/workflow</link>'));
  });

  it('writes all files to the output directory', () => {
    const out = path.join(root, 'out');
    writeCatalog(result, out);
    // Expected: the three JSON files, the feed and one body per README / compatibility / skill / agent / command.
    for (const file of ['index.json', 'releases.json', 'stats.json', 'feed.xml']) {
      assert.ok(fs.existsSync(path.join(out, file)), file);
    }
    const bodies = fs.readdirSync(path.join(out, 'bodies')).sort();
    assert.deepEqual(bodies, [
      'agent__workflow__builder.md',
      'agent__workflow__reviewer.md',
      'command__workflow__plan.md',
      'plugin__base-skills.md',
      'plugin__base-skills__compatibility.md',
      'plugin__workflow.md',
      'skill__base-skills__typescript-expert.md',
    ]);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8')).plugins.length, 2);
  });
});

describe('buildCatalog edge cases', () => {
  it('produces a valid empty catalog when the marketplace lists no plugins', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', marketplace([]));
    const result = buildCatalog({ root, env: ENV, now: NOW });
    // Expected: empty lists, zero counts, no git data (not a repository), a feed without items.
    assert.deepEqual(result.index.plugins, []);
    assert.deepEqual(result.index.artifacts, []);
    assert.deepEqual(result.stats.counts, { plugin: 0, skill: 0, agent: 0, command: 0, hook: 0, mcp: 0 });
    assert.equal(result.index.marketplace.commit, null);
    assert.equal(result.releases.releases.length, 0);
    assert.ok(!result.feed.includes('<item>'));
  });

  it('leaves git fields null for a plugin that has no commits and no tags', () => {
    const root = repo();
    writeFullFixture(root);
    const result = buildCatalog({ root, env: ENV, now: NOW });
    // Expected: no repository → no source commit and untagged releases.
    assert.equal(result.index.plugins[0].sourceCommit, null);
    assert.ok(result.releases.releases.every((r) => r.tag === null && r.sha === null));
    // Expected: updated falls back to the newest CHANGELOG date.
    assert.equal(result.index.plugins[0].updated, '2026-11-20');
  });

  it('uses SOURCE_DATE_EPOCH for generatedAt when no clock is given', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', marketplace([]));
    const result = buildCatalog({ root, env: { ...ENV, SOURCE_DATE_EPOCH: '1798761600' } });
    assert.equal(result.index.generatedAt, '2027-01-01T00:00:00.000Z');
  });
});

describe('build-index CLI', () => {
  it('exits 0 and writes files for a valid marketplace', () => {
    const root = repo();
    writeFullFixture(root);
    const run = runCli(root);
    // Expected: success, a summary line, files on disk.
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /plugin 2, skill 1, agent 2/);
    assert.ok(fs.existsSync(path.join(root, 'out', 'index.json')));
  });

  it('exits 1 with the file name when marketplace.json is not valid JSON', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', '{ "name": "x", ');
    const run = runCli(root);
    // Expected: exit 1, error names the file.
    assert.equal(run.status, 1);
    assert.match(run.stderr, /invalid JSON in \.claude-plugin\/marketplace\.json/);
  });

  it('exits 1 when a plugin.json is not valid JSON', () => {
    const root = repo();
    writeFullFixture(root);
    write(root, 'plugins/workflow/.claude-plugin/plugin.json', '{ "name": "workflow", }');
    const run = runCli(root);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /invalid JSON in plugins\/workflow\/\.claude-plugin\/plugin\.json/);
  });

  it('exits 1 when a marketplace entry points to a missing directory', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', marketplace([{ name: 'ghost', source: './plugins/ghost' }]));
    const run = runCli(root);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /marketplace entry "ghost": source "\.\/plugins\/ghost" does not exist/);
  });

  it('exits 1 when a plugin directory has no manifest', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', marketplace([{ name: 'half', source: './plugins/half' }]));
    write(root, 'plugins/half/README.md', '# Half\n');
    const run = runCli(root);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /plugin "half": missing manifest plugins\/half\/\.claude-plugin\/plugin\.json/);
  });

  it('exits 1 when a source escapes the repository', () => {
    const root = repo();
    write(root, '.claude-plugin/marketplace.json', marketplace([{ name: 'escape', source: '../../etc' }]));
    const run = runCli(root);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /points outside the repository/);
  });
});
