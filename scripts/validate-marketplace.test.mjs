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

function plugin(root, name, { version = '1.0.0', deps = [], files = {} } = {}) {
  write(root, `plugins/${name}/.claude-plugin/plugin.json`, {
    name,
    version,
    description: `${name} plugin`,
    author: { name: 'AI Engineering' },
    license: 'MIT',
    keywords: ['test'],
    dependencies: deps,
    metadata: { owner: 'team', support: 'https://example.com', status: 'approved', permissions: { network: 'none', secrets: [] } },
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
