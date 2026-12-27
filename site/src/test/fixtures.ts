// Test-only catalog data. Never imported by the app, so it never reaches the built site.
import type { ArtifactRecord, CatalogData, PluginRecord, Release } from '../lib/types';

const REPO = 'https://github.com/example-org/example-marketplace';
const MARKETPLACE = 'example-marketplace';

function plugin(overrides: Partial<PluginRecord> & Pick<PluginRecord, 'name'>): PluginRecord {
  const { name } = overrides;
  return {
    id: `plugin:${name}`,
    kind: 'plugin',
    displayName: name,
    description: `${name} description`,
    plugin: name,
    keywords: [],
    author: 'Platform Team',
    version: '1.0.0',
    status: 'approved',
    updated: '2026-12-01T10:00:00Z',
    installCommand: `/plugin install ${name}@${MARKETPLACE}`,
    sourcePath: `plugins/${name}`,
    githubUrl: `${REPO}/tree/main/plugins/${name}`,
    bodyRef: `bodies/plugin__${name}.md`,
    searchText: '',
    cliInstallCommand: `claude plugin install ${name}@${MARKETPLACE} --scope project`,
    category: null,
    tags: [],
    license: 'MIT',
    homepage: null,
    repository: REPO,
    authorUrl: null,
    compatibility: { claudeCode: '>=2.1.110', label: 'Claude Code >=2.1.110', bodyRef: null },
    owner: 'Platform Team',
    backupOwner: null,
    support: 'https://example.invalid/support',
    deprecation: null,
    permissions: { filesystem: 'reads the repository', shell: 'none', network: 'none', secrets: [] },
    networkHosts: [],
    dependencies: [],
    dependents: [],
    lastEval: null,
    sourceCommit: null,
    components: { skill: 0, agent: 0, command: 0, hook: 0, mcp: 0 },
    artifactIds: [],
    ...overrides,
  };
}

function artifact(overrides: Partial<ArtifactRecord> & Pick<ArtifactRecord, 'kind' | 'name' | 'plugin'>): ArtifactRecord {
  const { kind, name, plugin: owner } = overrides;
  return {
    id: `${kind}:${owner}:${name}`,
    displayName: name,
    description: `${name} description`,
    pluginDisplayName: owner,
    keywords: [],
    author: 'Platform Team',
    version: '1.0.0',
    status: 'approved',
    updated: '2026-12-01T10:00:00Z',
    installCommand: `/plugin install ${owner}@${MARKETPLACE}`,
    sourcePath: `plugins/${owner}/${kind}s/${name}.md`,
    githubUrl: `${REPO}/blob/main/plugins/${owner}/${kind}s/${name}.md`,
    bodyRef: `bodies/${kind}__${owner}__${name}.md`,
    searchText: '',
    invocation: null,
    ...overrides,
  };
}

export function fixtureData(): CatalogData {
  const skills = artifact({
    kind: 'skill',
    name: 'typescript-expert',
    plugin: 'paved-path',
    displayName: 'TypeScript Expert',
    pluginDisplayName: 'Paved Path',
    description: 'Type-level TypeScript help for generics and inference.',
    keywords: ['typescript', 'testing'],
    invocation: '/paved-path:typescript-expert',
    searchText: 'Conditional types, mapped types and the satisfies operator.',
    githubUrl: `${REPO}/blob/main/plugins/paved-path/skills/typescript-expert/SKILL.md`,
    skill: {
      triggers: ['Fix this generic constraint', 'Explain conditional types'],
      scripts: ['scripts/check.py'],
      references: ['references/generics.md'],
      otherFiles: [],
      allowedTools: ['Read', 'Grep'],
    },
  });
  const unitTesting = artifact({
    kind: 'skill',
    name: 'unit-testing',
    plugin: 'paved-path',
    pluginDisplayName: 'Paved Path',
    description: 'Hermetic unit tests with a fixed clock.',
    keywords: ['typescript', 'testing'],
    invocation: '/paved-path:unit-testing',
    updated: '2026-12-20T10:00:00Z',
    skill: { triggers: [], scripts: [], references: [], otherFiles: [], allowedTools: [] },
  });
  const researcher = artifact({
    kind: 'agent',
    name: 'researcher',
    plugin: 'research-kit',
    pluginDisplayName: 'Research Kit',
    description: 'Read-only research agent that finds facts in code and on the web.',
    keywords: ['research'],
    author: 'AI Engineering',
    invocation: 'research-kit:researcher',
    agent: {
      role: 'You find information and return it in a strict format.',
      tools: ['Read', 'Grep', 'Glob', 'WebSearch'],
      accessMode: 'read-only',
      inheritsAllTools: false,
      runsShell: false,
      model: 'sonnet',
    },
  });
  const hook = artifact({
    kind: 'hook',
    name: 'PostToolUse',
    plugin: 'research-kit',
    pluginDisplayName: 'Research Kit',
    description: '',
    author: 'AI Engineering',
    invocation: 'PostToolUse',
    bodyRef: null,
    sourcePath: 'plugins/research-kit/hooks/hooks.json',
    hook: {
      event: 'PostToolUse',
      source: 'plugins/research-kit/hooks/hooks.json',
      handlers: [
        { matcher: 'Edit|Write', type: 'command', command: 'npm run fmt', timeout: 30, sideEffects: 'rewrites the edited files with the formatter' },
      ],
    },
  });
  const mcp = artifact({
    kind: 'mcp',
    name: 'docs-server',
    plugin: 'research-kit',
    pluginDisplayName: 'Research Kit',
    description: '',
    author: 'AI Engineering',
    invocation: 'docs-server',
    bodyRef: null,
    mcp: {
      server: 'docs-server',
      source: 'plugins/research-kit/.mcp.json',
      transport: 'stdio',
      command: 'node',
      args: ['server.js'],
      url: null,
      envKeys: ['DOCS_TOKEN'],
      headerKeys: [],
      credentials: 'env: DOCS_TOKEN',
      auth: 'DOCS_TOKEN environment variable (read-only token)',
      dataAccessed: 'reads pages of the docs site; writes nothing',
      tools: [],
    },
  });

  const pavedPath = plugin({
    name: 'paved-path',
    displayName: 'Paved Path',
    description: 'Shared engineering skills: TypeScript, testing and architecture.',
    keywords: ['typescript', 'testing'],
    version: '1.2.0',
    dependents: [{ name: 'research-kit', range: '^1.0.0' }],
    components: { skill: 2, agent: 0, command: 0, hook: 0, mcp: 0 },
    artifactIds: [skills.id, unitTesting.id],
    lastEval: { version: '1.2.0', date: '2026-12-02', passed: 5, cases: 5, isCurrent: true, reportUrl: `${REPO}/blob/main/plugins/paved-path/evals/REPORT.md` },
    sourceCommit: { sha: '0123456789abcdef0123456789abcdef01234567', date: '2026-12-01T10:00:00Z', url: `${REPO}/commit/0123456789abcdef0123456789abcdef01234567` },
    searchText: 'Paved path README with onion architecture rules.',
  });
  const researchKit = plugin({
    name: 'research-kit',
    displayName: 'Research Kit',
    description: 'A read-only researcher agent plus a docs MCP server.',
    keywords: ['research'],
    author: 'AI Engineering',
    version: '0.3.0',
    status: 'deprecated',
    deprecation: { since: '2026-12-10', supportedUntil: '2027-03-01', replacement: 'paved-path' },
    permissions: { filesystem: 'reads the repository', shell: 'none', network: 'docs.example.invalid', secrets: ['DOCS_TOKEN: read-only token'] },
    dependencies: [
      { name: 'paved-path', range: '^1.0.0', marketplace: null, inMarketplace: true, resolvedVersion: '1.2.0', satisfied: true },
    ],
    components: { skill: 0, agent: 1, command: 0, hook: 1, mcp: 1 },
    artifactIds: [researcher.id, hook.id, mcp.id],
    updated: '2026-12-15T10:00:00Z',
  });

  const releases: Release[] = [
    {
      id: 'research-kit@0.3.0', plugin: 'research-kit', pluginDisplayName: 'Research Kit', version: '0.3.0',
      date: '2026-12-15', summary: 'Docs MCP server added', notes: '### Added\n\n- Docs MCP server added',
      tag: null, sha: null, tagDate: null, url: null, isCurrent: true,
    },
    {
      id: 'paved-path@1.2.0', plugin: 'paved-path', pluginDisplayName: 'Paved Path', version: '1.2.0',
      date: '2026-12-01', summary: 'Strict generics guidance', notes: '### Added\n\n- Strict generics guidance',
      tag: 'paved-path--v1.2.0', sha: '0123456789abcdef0123456789abcdef01234567', tagDate: '2026-12-01',
      url: `${REPO}/tree/paved-path--v1.2.0`, isCurrent: true,
    },
  ];

  return {
    index: {
      schemaVersion: 2,
      generatedAt: '2026-12-27T00:00:00.000Z',
      marketplace: {
        name: MARKETPLACE,
        description: 'Example marketplace',
        owner: { name: 'Platform Team', url: REPO, email: null },
        repoUrl: REPO,
        repoSlug: 'example-org/example-marketplace',
        siteUrl: 'https://example-org.github.io/example-marketplace/',
        commit: 'fedcba9876543210fedcba9876543210fedcba98',
        commitDate: '2026-12-26T00:00:00Z',
      },
      plugins: [pavedPath, researchKit],
      artifacts: [skills, unitTesting, researcher, hook, mcp],
      warnings: [],
    },
    releases,
  };
}

export function emptyData(): CatalogData {
  const data = fixtureData();
  return { index: { ...data.index, plugins: [], artifacts: [] }, releases: [] };
}

export const fixtureBodies: Record<string, string> = {
  'bodies/plugin__paved-path.md': '# Paved Path\n\n## Use case\n\nShared rules. See [the guide](docs/guide.md).\n',
  'bodies/skill__paved-path__typescript-expert.md': '# TypeScript Expert\n\nUse `satisfies`.\n',
};

export const fetchFixtureBody = async (ref: string) => {
  const body = fixtureBodies[ref];
  if (body === undefined) throw new Error(`missing ${ref}`);
  return body;
};
