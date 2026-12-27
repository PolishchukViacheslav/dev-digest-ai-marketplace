// Builds a throw-away marketplace repository in the OS temp directory for the generator tests.
// Nothing here is written under plugins/ of the real repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export function tempRepo() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-index-'));
}

export function write(root, rel, content) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
}

export function git(root, ...args) {
  return execFileSync('git', [
    '-C', root,
    '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'init.defaultBranch=main',
    ...args,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function marketplace(plugins) {
  return {
    name: 'fixture-marketplace',
    description: 'Fixture marketplace for tests.',
    owner: { name: 'Fixture Team', url: 'https://github.com/fixture-org/fixture-marketplace' },
    plugins,
  };
}

/**
 * A two-plugin marketplace: `base-skills` (skills) and `workflow` (agents, command, hooks, MCP; depends on base-skills).
 * `workflow` declares nothing in metadata.permissions.hooks / .mcp, so it covers the undeclared path.
 */
export function writeFullFixture(root) {
  write(root, '.claude-plugin/marketplace.json', marketplace([
    { name: 'base-skills', source: './plugins/base-skills', category: 'engineering', tags: ['skills'] },
    { name: 'workflow', source: './plugins/workflow', category: 'workflow', tags: ['agents'] },
  ]));

  write(root, 'plugins/base-skills/.claude-plugin/plugin.json', {
    name: 'base-skills',
    displayName: 'Base Skills',
    version: '1.2.0',
    description: 'Shared engineering skills.',
    author: { name: 'Platform Team' },
    license: 'MIT',
    keywords: ['typescript', 'testing'],
    engines: { 'claude-code': '>=2.1.110' },
    metadata: {
      owner: 'Platform Team',
      support: 'https://example.invalid/support',
      status: 'approved',
      permissions: { filesystem: 'reads the repository', shell: 'none', network: 'none', secrets: [] },
    },
  });
  write(root, 'plugins/base-skills/README.md', '# Base Skills\n\n## Use case\n\nTyped refactoring guidance.\n');
  write(root, 'plugins/base-skills/CHANGELOG.md', [
    '# Changelog', '', '## [Unreleased]', '', '- Work in progress', '',
    '## [1.2.0] - 2026-11-20', '', '### Added', '', '- Strict generics guidance', '',
    '## [1.0.0] - 2026-10-01', '', '### Added', '', '- First release', '',
    '[1.2.0]: https://example.invalid/compare', '',
  ].join('\n'));
  write(root, 'plugins/base-skills/COMPATIBILITY.md', '# Compatibility\n\nMinimum Claude Code version: 2.1.110.\n');
  write(root, 'plugins/base-skills/skills/typescript-expert/SKILL.md', [
    '---', 'name: typescript-expert', 'description: Type-level TypeScript help', 'allowed-tools: Read, Grep', '---',
    '', '# TypeScript Expert', '', 'Helps with generics.', '', '## When to use', '',
    '- "Fix this generic constraint"', '- Explain conditional types', '', '## Rules', '', '- Prefer unknown', '',
  ].join('\n'));
  write(root, 'plugins/base-skills/skills/typescript-expert/scripts/check.py', 'print("ok")\n');
  write(root, 'plugins/base-skills/skills/typescript-expert/references/generics.md', '# Generics\n');
  write(root, 'plugins/base-skills/skills/typescript-expert/examples.md', '# Examples\n');
  write(root, 'plugins/base-skills/skills/broken-skill/SKILL.md', '---\nname: [unclosed\ndescription: x\n---\n# Broken\n');

  write(root, 'plugins/workflow/.claude-plugin/plugin.json', {
    name: 'workflow',
    version: '2.0.0',
    description: 'Spec-driven workflow.',
    author: { name: 'AI Engineering', url: 'https://example.invalid' },
    license: 'MIT',
    keywords: ['workflow', 'planning'],
    dependencies: [{ name: 'base-skills', version: '^1.0.0' }, 'missing-plugin'],
    hooks: { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'echo start' }] }] } },
    metadata: {
      owner: 'AI Engineering',
      backupOwner: 'Platform Team',
      support: 'https://example.invalid/issues',
      status: 'deprecated',
      deprecation: { since: '2026-12-01', supportedUntil: '2027-03-01', replacement: 'base-skills' },
      permissions: {
        filesystem: 'writes specs/',
        shell: 'runs tests',
        network: 'api.example.invalid',
        secrets: ['FIXTURE_TOKEN: read-only token'],
      },
    },
  });
  write(root, 'plugins/workflow/README.md', '# Workflow\n\nPlans and verifies features.\n');
  write(root, 'plugins/workflow/CHANGELOG.md', '# Changelog\n\n## [2.0.0] - 2026-12-10\n\n### Breaking\n\n- New plan format\n\n## [1.0.0] - 2026-09-01\n\n- First\n');
  write(root, 'plugins/workflow/evals/REPORT.md', '---\nversion: 2.0.0\ndate: 2026-12-09\npassed: 5\ncases: 6\n---\n# Report\n');
  write(root, 'plugins/workflow/agents/reviewer.md', [
    '---', 'name: reviewer', 'description: Reviews plans', 'tools: Read, Grep, Glob', 'model: sonnet', '---', '',
    'You review plans and report gaps. You write nothing.', '',
  ].join('\n'));
  write(root, 'plugins/workflow/agents/builder.md', [
    '---', 'name: builder', 'description: Builds features', 'tools:', '  - Read', '  - Edit', '  - Bash', '---', '',
    'You implement one task.', '',
  ].join('\n'));
  write(root, 'plugins/workflow/commands/plan.md', '---\ndescription: Create a plan\nargument-hint: <spec>\n---\nPlan the spec.\n');
  write(root, 'plugins/workflow/hooks/hooks.json', {
    description: 'Formats after edits',
    hooks: { PostToolUse: [{ matcher: 'Edit|Write', hooks: [{ type: 'command', command: 'npm run fmt', timeout: 30 }] }] },
  });
  write(root, 'plugins/workflow/.mcp.json', {
    mcpServers: {
      'fixture-server': {
        command: 'node',
        args: ['${CLAUDE_PLUGIN_ROOT}/server.js'],
        env: { FIXTURE_TOKEN: 'super-secret-value-123' },
        headers: { Authorization: 'Bearer header-secret-456' },
      },
    },
  });
}

export const GUARD_SIDE_EFFECTS = 'reads the proposed shell command and blocks it when it matches the deny list; writes nothing';
export const TICKETS_AUTH = 'TICKETS_TOKEN environment variable (read-only API token)';
export const TICKETS_DATA = 'reads ticket titles, descriptions and comments of one project; writes nothing';

/**
 * A one-plugin marketplace: `guarded-tools` ships one hook (PreToolUse on Bash) and one MCP server (HTTP),
 * both declared in metadata.permissions.
 */
export function writeDeclaredFixture(root) {
  write(root, '.claude-plugin/marketplace.json', marketplace([
    { name: 'guarded-tools', source: './plugins/guarded-tools', category: 'security', tags: ['hooks', 'mcp'] },
  ]));
  write(root, 'plugins/guarded-tools/.claude-plugin/plugin.json', {
    name: 'guarded-tools',
    version: '0.1.0',
    description: 'A shell guard hook and a read-only tickets MCP server.',
    author: { name: 'Security Team' },
    license: 'MIT',
    keywords: ['security', 'tickets'],
    metadata: {
      owner: 'Security Team',
      support: 'https://example.invalid/issues',
      status: 'experimental',
      permissions: {
        filesystem: 'none',
        shell: 'a PreToolUse hook script',
        network: 'mcp.example.invalid',
        secrets: ['TICKETS_TOKEN: read-only API token'],
        hooks: [{ event: 'PreToolUse', matcher: 'Bash', sideEffects: GUARD_SIDE_EFFECTS }],
        mcp: [{ server: 'tickets', auth: TICKETS_AUTH, dataAccessed: TICKETS_DATA, tools: ['search_tickets', 'get_ticket'] }],
      },
    },
  });
  write(root, 'plugins/guarded-tools/README.md', '# Guarded Tools\n\n## Use case\n\nBlocks dangerous commands.\n');
  write(root, 'plugins/guarded-tools/CHANGELOG.md', '# Changelog\n\n## [0.1.0] - 2026-12-27\n\n### Added\n\n- First release\n');
  write(root, 'plugins/guarded-tools/hooks/hooks.json', {
    hooks: {
      PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/scripts/guard.sh', timeout: 10 }] }],
    },
  });
  write(root, 'plugins/guarded-tools/.mcp.json', {
    mcpServers: {
      tickets: {
        type: 'http',
        url: 'https://mcp.example.invalid/tickets',
        headers: { Authorization: 'Bearer tickets-secret-789' },
      },
    },
  });
}
