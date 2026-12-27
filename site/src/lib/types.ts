// Shapes of the generated files in public/ (docs/SITE-SPEC.md §5). Written by scripts/build-index.mjs.

export type Kind = 'plugin' | 'skill' | 'agent' | 'command' | 'hook' | 'mcp';
export type ComponentKind = Exclude<Kind, 'plugin'>;
export type Status = 'experimental' | 'approved' | 'default-on' | 'required' | 'deprecated' | 'unknown';

export const KINDS: readonly Kind[] = ['plugin', 'skill', 'agent', 'command', 'hook', 'mcp'];
export const COMPONENT_KINDS: readonly ComponentKind[] = ['skill', 'agent', 'command', 'hook', 'mcp'];

export interface BaseRecord {
  id: string;
  kind: Kind;
  name: string;
  displayName: string;
  description: string;
  plugin: string;
  keywords: string[];
  author: string;
  version: string | null;
  status: Status;
  updated: string | null;
  installCommand: string;
  sourcePath: string;
  githubUrl: string;
  bodyRef: string | null;
  searchText: string;
}

export interface Dependency {
  name: string;
  range: string | null;
  marketplace: string | null;
  inMarketplace: boolean;
  resolvedVersion: string | null;
  satisfied: boolean | null;
}

export interface PluginRecord extends BaseRecord {
  kind: 'plugin';
  cliInstallCommand: string;
  category: string | null;
  tags: string[];
  license: string | null;
  homepage: string | null;
  repository: string | null;
  authorUrl: string | null;
  compatibility: { claudeCode: string | null; label: string; bodyRef: string | null };
  owner: string | null;
  backupOwner: string | null;
  support: string | null;
  deprecation: { since: string | null; supportedUntil: string | null; replacement: string | null } | null;
  permissions: { filesystem: string | null; shell: string | null; network: string | null; secrets: string[] } | null;
  networkHosts: string[];
  dependencies: Dependency[];
  dependents: Array<{ name: string; range: string | null }>;
  lastEval: {
    version: string | null;
    date: string | null;
    passed: number | null;
    cases: number | null;
    isCurrent: boolean;
    reportUrl: string;
  } | null;
  sourceCommit: { sha: string; date: string | null; url: string } | null;
  components: Record<ComponentKind, number>;
  artifactIds: string[];
}

export interface SkillDetails {
  triggers: string[];
  scripts: string[];
  references: string[];
  otherFiles: string[];
  allowedTools: string[];
}

export interface AgentDetails {
  role: string | null;
  tools: string[];
  accessMode: 'read-only' | 'read-write';
  inheritsAllTools: boolean;
  runsShell: boolean;
  model: string | null;
}

export interface CommandDetails {
  argumentHint: string | null;
  allowedTools: string[];
  model: string | null;
}

export interface HookHandler {
  matcher: string | null;
  type: string;
  command: string | null;
  timeout: number | null;
  /** From plugin.json metadata.permissions.hooks; null when the plugin does not declare it. */
  sideEffects: string | null;
}

export interface HookDetails {
  event: string;
  source: string;
  handlers: HookHandler[];
}

export interface McpDetails {
  server: string;
  source: string;
  transport: 'stdio' | 'http' | 'sse' | 'unknown';
  command: string | null;
  args: string[];
  url: string | null;
  envKeys: string[];
  headerKeys: string[];
  /** What the config references for authentication, names only: "none", "env: A, B", "headers: X". */
  credentials: string;
  /** From plugin.json metadata.permissions.mcp; null when the plugin does not declare them. */
  auth: string | null;
  dataAccessed: string | null;
  /** Declared tool names; empty when they are only discovered at runtime. */
  tools: string[];
}

export interface ArtifactRecord extends BaseRecord {
  kind: ComponentKind;
  pluginDisplayName: string;
  invocation: string | null;
  skill?: SkillDetails;
  agent?: AgentDetails;
  command?: CommandDetails;
  hook?: HookDetails;
  mcp?: McpDetails;
}

export type CatalogRecord = PluginRecord | ArtifactRecord;

export interface MarketplaceInfo {
  name: string;
  description: string | null;
  owner: { name: string; url: string | null; email: string | null } | null;
  repoUrl: string;
  repoSlug: string | null;
  siteUrl: string;
  commit: string | null;
  commitDate: string | null;
}

export interface CatalogIndex {
  schemaVersion: number;
  generatedAt: string;
  marketplace: MarketplaceInfo;
  plugins: PluginRecord[];
  artifacts: ArtifactRecord[];
  warnings: string[];
}

export interface Release {
  id: string;
  plugin: string;
  pluginDisplayName: string;
  version: string;
  date: string | null;
  summary: string;
  notes: string;
  tag: string | null;
  sha: string | null;
  tagDate: string | null;
  url: string | null;
  isCurrent: boolean;
}

export interface ReleasesFile {
  schemaVersion: number;
  generatedAt: string;
  releases: Release[];
}

export interface CatalogData {
  index: CatalogIndex;
  releases: Release[];
}
