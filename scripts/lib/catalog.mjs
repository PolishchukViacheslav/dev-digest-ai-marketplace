// Builds the catalog (index, releases, stats, bodies, RSS) from a marketplace repository.
// Contract: docs/SITE-SPEC.md §4–§5.
import fs from 'node:fs';
import path from 'node:path';
import { FrontmatterError, list, splitFrontmatter, str } from './frontmatter.mjs';
import { firstHeading, firstParagraph, listItems, parseChangelog, section, toPlainText } from './markdown.mjs';
import { compareVersions, satisfies } from './semver.mjs';
import { headCommit, lastCommitFor, listTags, originUrl } from './git.mjs';
import { buildRss } from './rss.mjs';

export const SCHEMA_VERSION = 1;
export const KINDS = ['plugin', 'skill', 'agent', 'command', 'hook', 'mcp'];
export const STATUSES = ['experimental', 'approved', 'default-on', 'required', 'deprecated'];
const COMPONENT_KINDS = KINDS.slice(1);
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const DEFAULT_REPO_URL = 'https://github.com/PolishchukViacheslav/dev-digest-ai-marketplace';
const FEED_LIMIT = 50;

/** A problem that must stop the build (exit 1). */
export class IndexBuildError extends Error {}

const posix = (value) => value.split(path.sep).join('/');
const isDir = (target) => fs.existsSync(target) && fs.statSync(target).isDirectory();
const isFile = (target) => fs.existsSync(target) && fs.statSync(target).isFile();

function readText(file) {
  return isFile(file) ? fs.readFileSync(file, 'utf8') : null;
}

function readJson(file, rel) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new IndexBuildError(`cannot read ${rel}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new IndexBuildError(`invalid JSON in ${rel}: ${error.message}`);
  }
}

/** Files under `dir`, recursively, as paths relative to `base` (posix), sorted. */
function listFiles(dir, base) {
  if (!isDir(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(posix(path.relative(base, full)));
    }
  };
  walk(dir);
  return out.sort();
}

const asArray = (value) => (value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]);
const uniq = (values) => [...new Set(values)];
const strings = (value) => asArray(value).filter((item) => typeof item === 'string' && item.trim()).map((s) => s.trim());

export function bodyRefFor(id) {
  return `bodies/${id.replaceAll(':', '__')}.md`;
}

function dateOnly(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return str(value);
}

function numberOrNull(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

function repoSlugOf(url) {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?\/?$/.exec(url ?? '');
  return match ? `${match[1]}/${match[2]}` : null;
}

function siteUrlFor(slug) {
  if (!slug) return 'https://polishchukviacheslav.github.io/dev-digest-ai-marketplace/';
  const [owner, repo] = slug.split('/');
  return `https://${owner.toLowerCase()}.github.io/${repo}/`;
}

const withSlash = (url) => (url.endsWith('/') ? url : `${url}/`);

/**
 * Reads the repository at `root` and returns everything the site needs.
 * Throws IndexBuildError for problems that must fail the build; reports the rest through `warn`.
 */
export function buildCatalog({ root: rootDir, env = process.env, now, warn = () => {} } = {}) {
  if (!rootDir) throw new IndexBuildError('root directory is required');
  const root = path.resolve(rootDir);
  const warnings = [];
  const report = (message) => {
    warnings.push(message);
    warn(message);
  };
  const rel = (target) => posix(path.relative(root, target)) || '.';

  const marketplaceFile = path.join(root, '.claude-plugin', 'marketplace.json');
  if (!isFile(marketplaceFile)) throw new IndexBuildError(`missing ${rel(marketplaceFile)}`);
  const marketplace = readJson(marketplaceFile, rel(marketplaceFile));
  if (!marketplace || typeof marketplace !== 'object' || Array.isArray(marketplace)) {
    throw new IndexBuildError(`${rel(marketplaceFile)} must contain a JSON object`);
  }
  if (typeof marketplace.name !== 'string' || !marketplace.name.trim()) {
    throw new IndexBuildError(`${rel(marketplaceFile)}: "name" must be a non-empty string`);
  }
  const entries = marketplace.plugins ?? [];
  if (!Array.isArray(entries)) throw new IndexBuildError(`${rel(marketplaceFile)}: "plugins" must be an array`);

  const generatedAt = (now ?? (env.SOURCE_DATE_EPOCH ? new Date(Number(env.SOURCE_DATE_EPOCH) * 1000) : new Date()))
    .toISOString();
  const ownerUrl = repoSlugOf(marketplace.owner?.url) ? marketplace.owner.url.replace(/\/$/, '') : null;
  const repoUrl = (env.REPO_URL || originUrl(root) || ownerUrl || DEFAULT_REPO_URL).replace(/\/$/, '');
  const repoSlug = repoSlugOf(repoUrl);
  const siteUrl = withSlash(env.SITE_URL || siteUrlFor(repoSlug));
  const branch = env.REPO_BRANCH || 'main';
  const head = headCommit(root);
  const tags = listTags(root);
  const marketplaceName = marketplace.name.trim();

  const ctx = { root, rel, report, repoUrl, branch, marketplaceName, marketplace, bodies: new Map() };
  const plugins = [];
  const artifacts = [];
  const changelogs = new Map();
  const seen = new Set();

  entries.forEach((entry, position) => {
    const label = `marketplace entry #${position + 1}`;
    if (!entry || typeof entry !== 'object') throw new IndexBuildError(`${label} is not an object`);
    const name = str(entry.name);
    if (!name) throw new IndexBuildError(`${label} has no "name"`);
    if (seen.has(name)) throw new IndexBuildError(`marketplace entry "${name}" is listed twice`);
    seen.add(name);
    if (typeof entry.source !== 'string') {
      report(`plugin "${name}": source is not a path in this repository, skipped`);
      return;
    }
    const pluginRoot = str(marketplace.metadata?.pluginRoot);
    const source = entry.source;
    const dir = path.resolve(root, !/^\.\.?\//.test(source) && pluginRoot ? path.join(pluginRoot, source) : source);
    if (dir !== root && !dir.startsWith(root + path.sep)) {
      throw new IndexBuildError(`marketplace entry "${name}": source "${source}" points outside the repository`);
    }
    if (!isDir(dir)) {
      throw new IndexBuildError(`marketplace entry "${name}": source "${source}" does not exist (${rel(dir)})`);
    }
    const manifestFile = path.join(dir, '.claude-plugin', 'plugin.json');
    if (!isFile(manifestFile)) throw new IndexBuildError(`plugin "${name}": missing manifest ${rel(manifestFile)}`);
    const manifest = readJson(manifestFile, rel(manifestFile));
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      throw new IndexBuildError(`plugin "${name}": ${rel(manifestFile)} must contain a JSON object`);
    }
    if (manifest.name && manifest.name !== name) {
      report(`plugin "${name}": plugin.json name "${manifest.name}" differs from the marketplace entry`);
    }
    const { plugin, components, changelog } = collectPlugin(ctx, { entry, name, dir, manifest });
    plugins.push(plugin);
    artifacts.push(...components);
    changelogs.set(name, changelog);
  });

  resolveDependencies(plugins, marketplaceName, report);

  const releases = [];
  for (const plugin of plugins) {
    for (const release of changelogs.get(plugin.name)) {
      const tag = `${plugin.name}--v${release.version}`;
      const tagged = tags.get(tag);
      releases.push({
        id: `${plugin.name}@${release.version}`,
        plugin: plugin.name,
        pluginDisplayName: plugin.displayName,
        version: release.version,
        date: release.date,
        summary: release.summary,
        notes: release.notes,
        tag: tagged ? tag : null,
        sha: tagged?.sha ?? null,
        tagDate: tagged?.date ?? null,
        url: tagged ? `${repoUrl}/tree/${encodeURIComponent(tag)}` : null,
        isCurrent: release.version === plugin.version,
      });
    }
  }
  releases.sort((a, b) => {
    if (a.date !== b.date) {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date < b.date ? 1 : -1;
    }
    return compareVersions(b.version, a.version) || a.plugin.localeCompare(b.plugin);
  });

  const counts = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
  counts.plugin = plugins.length;
  for (const artifact of artifacts) counts[artifact.kind] += 1;
  const statuses = {};
  for (const plugin of plugins) statuses[plugin.status] = (statuses[plugin.status] ?? 0) + 1;

  const marketplaceInfo = {
    name: marketplaceName,
    description: str(marketplace.description) ?? str(marketplace.metadata?.description),
    owner: marketplace.owner && typeof marketplace.owner === 'object'
      ? { name: str(marketplace.owner.name) ?? '', url: str(marketplace.owner.url), email: str(marketplace.owner.email) }
      : null,
    repoUrl,
    repoSlug,
    siteUrl,
    commit: head?.sha ?? null,
    commitDate: head?.date ?? null,
  };

  const index = { schemaVersion: SCHEMA_VERSION, generatedAt, marketplace: marketplaceInfo, plugins, artifacts, warnings };
  const releasesFile = { schemaVersion: SCHEMA_VERSION, generatedAt, releases };
  const stats = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt,
    marketplace: { name: marketplaceName, commit: marketplaceInfo.commit, commitDate: marketplaceInfo.commitDate },
    counts,
    statuses,
    releases: releases.length,
    warnings: warnings.length,
  };
  const feed = buildRss({
    title: `${marketplaceName} releases`,
    link: siteUrl,
    description: marketplaceInfo.description ?? `Plugin releases of ${marketplaceName}`,
    lastBuildDate: generatedAt,
    items: releases.slice(0, FEED_LIMIT).map((release) => ({
      title: `${release.pluginDisplayName} v${release.version}`,
      link: `${siteUrl}#/plugin/${encodeURIComponent(release.plugin)}`,
      guid: release.id,
      date: release.date,
      category: release.plugin,
      description: release.summary,
    })),
  });

  return { index, releases: releasesFile, stats, feed, bodies: ctx.bodies };
}

function collectPlugin(ctx, { entry, name, dir, manifest }) {
  const { rel, report, repoUrl, branch, marketplaceName } = ctx;
  const relDir = rel(dir);
  const readme = readText(path.join(dir, 'README.md'));
  const changelogText = readText(path.join(dir, 'CHANGELOG.md'));
  const compatibility = readText(path.join(dir, 'COMPATIBILITY.md'));
  const meta = manifest.metadata && typeof manifest.metadata === 'object' ? manifest.metadata : {};
  const changelog = changelogText ? parseChangelog(changelogText) : [];
  if (!readme) report(`plugin "${name}": no README.md`);
  if (!changelogText) report(`plugin "${name}": no CHANGELOG.md`);

  const author = typeof manifest.author === 'string'
    ? { name: manifest.author, url: null }
    : { name: str(manifest.author?.name), url: str(manifest.author?.url) };
  const authorName = author.name ?? str(ctx.marketplace.owner?.name) ?? '';
  const version = str(manifest.version) ?? str(entry.version);
  const status = STATUSES.includes(meta.status) ? meta.status : 'unknown';
  const displayName = str(manifest.displayName) ?? str(entry.displayName) ?? name;
  const description = str(manifest.description) ?? str(entry.description) ?? (readme && firstParagraph(readme)) ?? '';
  const keywords = uniq([...strings(manifest.keywords), ...(manifest.keywords ? [] : strings(entry.keywords))]);
  const installCommand = `/plugin install ${name}@${marketplaceName}`;
  const sourceCommit = lastCommitFor(ctx.root, relDir);
  const newestChangelogDate = changelog.map((c) => c.date).filter(Boolean).sort().at(-1) ?? null;
  const updated = sourceCommit?.date ?? newestChangelogDate;
  const id = `plugin:${name}`;
  const github = (target, isTree = false) =>
    `${repoUrl}/${isTree ? 'tree' : 'blob'}/${branch}/${target.split('/').map(encodeURIComponent).join('/')}`;

  const bodyRef = readme ? bodyRefFor(id) : null;
  if (readme) ctx.bodies.set(bodyRef, readme);
  const compatibilityRef = compatibility ? bodyRefFor(`${id}:compatibility`) : null;
  if (compatibility) ctx.bodies.set(compatibilityRef, compatibility);

  const claudeCode = str(manifest.engines?.['claude-code']);
  const minimum = compatibility && /minimum[^\n]*?(\d+\.\d+\.\d+)/i.exec(compatibility);
  const compatibilityLabel = claudeCode ? `Claude Code ${claudeCode}` : minimum ? `Claude Code >=${minimum[1]}` : 'unknown';

  let deprecation = null;
  if (meta.deprecation && typeof meta.deprecation === 'object') {
    deprecation = {
      since: dateOnly(meta.deprecation.since),
      supportedUntil: dateOnly(meta.deprecation.supportedUntil),
      replacement: str(meta.deprecation.replacement),
    };
  } else if (status === 'deprecated') {
    deprecation = { since: null, supportedUntil: null, replacement: null };
  }

  const permissions = meta.permissions && typeof meta.permissions === 'object'
    ? {
        filesystem: describe(meta.permissions.filesystem),
        shell: describe(meta.permissions.shell),
        network: describe(meta.permissions.network),
        secrets: strings(meta.permissions.secrets),
      }
    : null;

  const lastEval = readEvalReport(ctx, dir, name, version, github);

  const base = {
    plugin: name,
    pluginDisplayName: displayName,
    keywords,
    author: authorName,
    version,
    status,
    updated,
    installCommand,
  };

  const components = [
    ...collectSkills(ctx, dir, manifest, base, github),
    ...collectAgents(ctx, dir, manifest, base, github),
    ...collectCommands(ctx, dir, manifest, base, github),
    ...collectHooks(ctx, dir, manifest, base, github),
    ...collectMcpServers(ctx, dir, manifest, meta, base, github),
  ];

  const componentCounts = Object.fromEntries(COMPONENT_KINDS.map((kind) => [kind, 0]));
  for (const component of components) componentCounts[component.kind] += 1;

  const plugin = {
    id,
    kind: 'plugin',
    name,
    displayName,
    description,
    plugin: name,
    keywords,
    author: authorName,
    version,
    status,
    updated,
    installCommand,
    cliInstallCommand: `claude plugin install ${name}@${marketplaceName} --scope project`,
    sourcePath: relDir,
    githubUrl: github(relDir, true),
    bodyRef,
    searchText: readme ? toPlainText(readme) : '',
    category: str(entry.category),
    tags: strings(entry.tags),
    license: str(manifest.license),
    homepage: str(manifest.homepage),
    repository: typeof manifest.repository === 'string' ? manifest.repository : str(manifest.repository?.url),
    authorUrl: author.url,
    compatibility: { claudeCode, label: compatibilityLabel, bodyRef: compatibilityRef },
    owner: str(meta.owner),
    backupOwner: str(meta.backupOwner),
    support: str(meta.support),
    deprecation,
    permissions,
    networkHosts: strings(manifest.network?.hosts),
    dependencies: readDependencies(manifest.dependencies),
    dependents: [],
    lastEval,
    sourceCommit: sourceCommit ? { ...sourceCommit, url: `${repoUrl}/commit/${sourceCommit.sha}` } : null,
    components: componentCounts,
    artifactIds: components.map((component) => component.id),
  };
  return { plugin, components, changelog };
}

function describe(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (Array.isArray(value)) return value.map(String).join(', ') || null;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function readEvalReport(ctx, dir, name, version, github) {
  const file = path.join(dir, 'evals', 'REPORT.md');
  const text = readText(file);
  if (!text) return null;
  let data;
  try {
    ({ data } = splitFrontmatter(text));
  } catch (error) {
    ctx.report(`plugin "${name}": ${ctx.rel(file)} has broken frontmatter (${error.message}), last eval skipped`);
    return null;
  }
  let passed = numberOrNull(data.passed);
  let cases = numberOrNull(data.cases);
  const ratio = typeof data.passed === 'string' && /^(\d+)\s*\/\s*(\d+)$/.exec(data.passed.trim());
  if (ratio) {
    passed = Number(ratio[1]);
    cases = cases ?? Number(ratio[2]);
  }
  const reportVersion = str(data.version);
  return {
    version: reportVersion,
    date: dateOnly(data.date),
    passed,
    cases,
    isCurrent: reportVersion !== null && reportVersion === version,
    reportUrl: github(ctx.rel(file)),
  };
}

function readDependencies(value) {
  const out = [];
  for (const item of asArray(value)) {
    if (typeof item === 'string') {
      const [depName, depMarketplace] = item.split('@');
      if (depName) out.push({ name: depName.trim(), range: null, marketplace: depMarketplace?.trim() || null });
    } else if (item && typeof item === 'object' && typeof item.name === 'string') {
      out.push({ name: item.name.trim(), range: str(item.version), marketplace: str(item.marketplace) });
    }
  }
  return out.map((dep) => ({ ...dep, inMarketplace: false, resolvedVersion: null, satisfied: null }));
}

function resolveDependencies(plugins, marketplaceName, report) {
  const byName = new Map(plugins.map((plugin) => [plugin.name, plugin]));
  for (const plugin of plugins) {
    for (const dep of plugin.dependencies) {
      const local = dep.marketplace === null || dep.marketplace === marketplaceName;
      const target = local ? byName.get(dep.name) : undefined;
      if (!target) {
        if (local) report(`plugin "${plugin.name}": dependency "${dep.name}" is not in this marketplace`);
        continue;
      }
      dep.inMarketplace = true;
      dep.resolvedVersion = target.version;
      dep.satisfied = dep.range === null ? true : target.version ? satisfies(target.version, dep.range) : null;
      if (dep.satisfied === false) {
        report(`plugin "${plugin.name}": dependency ${dep.name} ${dep.range} is not satisfied by ${target.version}`);
      }
      target.dependents.push({ name: plugin.name, range: dep.range });
    }
  }
}

/** Reads a markdown component; returns null (with a warning) when its frontmatter is broken. */
function readComponent(ctx, file, label) {
  const text = readText(file);
  if (text === null) {
    ctx.report(`${label}: ${ctx.rel(file)} not found, skipped`);
    return null;
  }
  try {
    return splitFrontmatter(text);
  } catch (error) {
    if (!(error instanceof FrontmatterError)) throw error;
    ctx.report(`${label}: broken frontmatter in ${ctx.rel(file)} (${error.message}), skipped`);
    return null;
  }
}

function artifactBase(ctx, base, kind, name, extra) {
  const id = `${kind}:${base.plugin}:${name}`;
  return { id, kind, name, ...base, ...extra };
}

function pushUnique(ctx, list, artifact) {
  if (list.some((existing) => existing.id === artifact.id)) {
    ctx.report(`${artifact.id}: declared twice, second copy skipped`);
    return;
  }
  list.push(artifact);
}

function withBody(ctx, artifact, body) {
  const trimmed = body.trim();
  if (!trimmed) return { ...artifact, bodyRef: null, searchText: '' };
  const bodyRef = bodyRefFor(artifact.id);
  ctx.bodies.set(bodyRef, `${trimmed}\n`);
  return { ...artifact, bodyRef, searchText: toPlainText(trimmed) };
}

function resolveInside(ctx, dir, target, label) {
  const full = path.resolve(dir, target);
  if (full !== dir && !full.startsWith(dir + path.sep)) {
    ctx.report(`${label}: path "${target}" points outside the plugin, skipped`);
    return null;
  }
  return full;
}

function collectSkills(ctx, dir, manifest, base, github) {
  const label = `plugin "${base.plugin}"`;
  const roots = [path.join(dir, 'skills')];
  for (const extra of strings(manifest.skills)) {
    const full = resolveInside(ctx, dir, extra, label);
    if (full && !roots.includes(full)) roots.push(full);
  }
  const skillDirs = [];
  for (const scanRoot of roots) {
    if (!isDir(scanRoot)) continue;
    if (isFile(path.join(scanRoot, 'SKILL.md'))) {
      skillDirs.push(scanRoot);
      continue;
    }
    for (const entry of fs.readdirSync(scanRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const skillDir = path.join(scanRoot, entry.name);
      if (isFile(path.join(skillDir, 'SKILL.md'))) skillDirs.push(skillDir);
      else ctx.report(`${label}: ${ctx.rel(skillDir)} has no SKILL.md, skipped`);
    }
  }
  const out = [];
  for (const skillDir of skillDirs) {
    const file = path.join(skillDir, 'SKILL.md');
    const parsed = readComponent(ctx, file, label);
    if (!parsed) continue;
    const { data, body } = parsed;
    const name = str(data.name) ?? path.basename(skillDir);
    const triggers = listItems(section(body, /^when to use\b/i, { untilAnyHeading: true }));
    const artifact = artifactBase(ctx, base, 'skill', name, {
      displayName: firstHeading(body) ?? name,
      description: str(data.description) ?? firstParagraph(body) ?? '',
      invocation: `/${base.plugin}:${name}`,
      sourcePath: ctx.rel(file),
      githubUrl: github(ctx.rel(file)),
      skill: {
        triggers,
        scripts: listFiles(path.join(skillDir, 'scripts'), skillDir),
        references: listFiles(path.join(skillDir, 'references'), skillDir),
        otherFiles: listFiles(skillDir, skillDir)
          .filter((file) => file !== 'SKILL.md' && !file.startsWith('scripts/') && !file.startsWith('references/')),
        allowedTools: list(data['allowed-tools']),
      },
    });
    pushUnique(ctx, out, withBody(ctx, artifact, body));
  }
  return out;
}

function markdownFiles(dir) {
  return listFiles(dir, dir).filter((file) => file.toLowerCase().endsWith('.md')).map((file) => path.join(dir, file));
}

function collectAgents(ctx, dir, manifest, base, github) {
  const label = `plugin "${base.plugin}"`;
  let files;
  if (manifest.agents !== undefined) {
    files = strings(manifest.agents).map((target) => resolveInside(ctx, dir, target, label)).filter(Boolean)
      .flatMap((full) => (isDir(full) ? markdownFiles(full) : [full]));
  } else {
    const agentsDir = path.join(dir, 'agents');
    files = isDir(agentsDir)
      ? fs.readdirSync(agentsDir).filter((file) => file.toLowerCase().endsWith('.md')).sort()
        .map((file) => path.join(agentsDir, file))
      : [];
  }
  const out = [];
  for (const file of files) {
    const parsed = readComponent(ctx, file, label);
    if (!parsed) continue;
    const { data, body } = parsed;
    const name = str(data.name) ?? path.basename(file, path.extname(file));
    const tools = list(data.tools);
    const inheritsAllTools = tools.length === 0 || tools.includes('*');
    const writes = tools.some((tool) => WRITE_TOOLS.has(tool.replace(/\(.*$/, '')));
    const artifact = artifactBase(ctx, base, 'agent', name, {
      displayName: name,
      description: str(data.description) ?? firstParagraph(body) ?? '',
      invocation: `${base.plugin}:${name}`,
      sourcePath: ctx.rel(file),
      githubUrl: github(ctx.rel(file)),
      agent: {
        role: firstParagraph(body),
        tools,
        accessMode: inheritsAllTools || writes ? 'read-write' : 'read-only',
        inheritsAllTools,
        runsShell: inheritsAllTools || tools.some((tool) => tool.replace(/\(.*$/, '') === 'Bash'),
        model: str(data.model),
      },
    });
    pushUnique(ctx, out, withBody(ctx, artifact, body));
  }
  return out;
}

function collectCommands(ctx, dir, manifest, base, github) {
  const label = `plugin "${base.plugin}"`;
  const sources = [];
  const declared = manifest.commands;
  if (declared === undefined) {
    const commandsDir = path.join(dir, 'commands');
    for (const file of markdownFiles(commandsDir)) {
      sources.push({ file, name: posix(path.relative(commandsDir, file)).replace(/\.md$/i, '').split('/').join(':') });
    }
  } else if (declared && typeof declared === 'object' && !Array.isArray(declared)) {
    for (const [name, spec] of Object.entries(declared)) {
      if (typeof spec?.source === 'string') {
        const full = resolveInside(ctx, dir, spec.source, label);
        if (full) sources.push({ file: full, name });
      } else if (typeof spec?.content === 'string') {
        sources.push({ inline: spec.content, name, description: str(spec.description) });
      }
    }
  } else {
    for (const target of strings(declared)) {
      const full = resolveInside(ctx, dir, target, label);
      if (!full) continue;
      if (isDir(full)) {
        for (const file of markdownFiles(full)) {
          sources.push({ file, name: posix(path.relative(full, file)).replace(/\.md$/i, '').split('/').join(':') });
        }
      } else {
        sources.push({ file: full, name: path.basename(full, path.extname(full)) });
      }
    }
  }
  const out = [];
  for (const source of sources) {
    let parsed;
    if (source.inline !== undefined) {
      try {
        parsed = splitFrontmatter(source.inline);
      } catch (error) {
        ctx.report(`${label}: broken frontmatter in inline command "${source.name}" (${error.message}), skipped`);
        continue;
      }
    } else {
      parsed = readComponent(ctx, source.file, label);
    }
    if (!parsed) continue;
    const { data, body } = parsed;
    const sourcePath = source.file ? ctx.rel(source.file) : ctx.rel(path.join(dir, '.claude-plugin', 'plugin.json'));
    const artifact = artifactBase(ctx, base, 'command', source.name, {
      displayName: source.name,
      description: str(data.description) ?? source.description ?? firstParagraph(body) ?? '',
      invocation: `/${base.plugin}:${source.name}`,
      sourcePath,
      githubUrl: github(sourcePath),
      command: {
        argumentHint: str(data['argument-hint']),
        allowedTools: list(data['allowed-tools']),
        model: str(data.model),
      },
    });
    pushUnique(ctx, out, withBody(ctx, artifact, body));
  }
  return out;
}

/** JSON config sources: the default file plus a manifest field (path, inline object, or an array of both). */
function configSources(ctx, dir, defaultFile, declared, label, kind) {
  const sources = [];
  const defaultPath = path.join(dir, defaultFile);
  const manifestRel = ctx.rel(path.join(dir, '.claude-plugin', 'plugin.json'));
  const load = (full) => {
    const rel = ctx.rel(full);
    try {
      sources.push({ rel, data: JSON.parse(fs.readFileSync(full, 'utf8')) });
    } catch (error) {
      ctx.report(`${label}: invalid ${kind} config ${rel} (${error.message}), skipped`);
    }
  };
  if (isFile(defaultPath)) load(defaultPath);
  for (const item of asArray(declared)) {
    if (typeof item === 'string') {
      if (!item.toLowerCase().endsWith('.json')) {
        ctx.report(`${label}: ${kind} source "${item}" is not a JSON file and is not indexed`);
        continue;
      }
      const full = resolveInside(ctx, dir, item, label);
      if (!full) continue;
      if (full === defaultPath) continue;
      if (isFile(full)) load(full);
      else ctx.report(`${label}: ${kind} config "${item}" not found, skipped`);
    } else if (item && typeof item === 'object') {
      sources.push({ rel: manifestRel, data: item });
    }
  }
  return sources;
}

function collectHooks(ctx, dir, manifest, base, github) {
  const label = `plugin "${base.plugin}"`;
  const events = new Map();
  for (const { rel, data } of configSources(ctx, dir, path.join('hooks', 'hooks.json'), manifest.hooks, label, 'hooks')) {
    const map = data && typeof data.hooks === 'object' && !Array.isArray(data.hooks) ? data.hooks : data;
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      ctx.report(`${label}: ${rel} has no hooks map, skipped`);
      continue;
    }
    for (const [event, groups] of Object.entries(map)) {
      if (!Array.isArray(groups)) continue;
      const record = events.get(event) ?? { sources: new Set(), handlers: [], description: null };
      record.sources.add(rel);
      if (!record.description && typeof data.description === 'string') record.description = data.description.trim();
      for (const group of groups) {
        const matcher = str(group?.matcher);
        for (const hook of asArray(group?.hooks)) {
          if (!hook || typeof hook !== 'object') continue;
          record.handlers.push({
            matcher,
            type: str(hook.type) ?? 'command',
            command: str(hook.command) ?? str(hook.url) ?? str(hook.prompt) ?? null,
            timeout: numberOrNull(hook.timeout),
          });
        }
      }
      events.set(event, record);
    }
  }
  const out = [];
  for (const [event, record] of events) {
    const source = [...record.sources][0];
    out.push({
      ...artifactBase(ctx, base, 'hook', event, {
        displayName: event,
        description: record.description ?? '',
        invocation: event,
        sourcePath: source,
        githubUrl: github(source),
        bodyRef: null,
        searchText: [event, ...record.handlers.map((h) => [h.matcher, h.command].filter(Boolean).join(' '))].join(' '),
        hook: { event, source, handlers: record.handlers },
      }),
    });
  }
  return out;
}

function collectMcpServers(ctx, dir, manifest, meta, base, github) {
  const label = `plugin "${base.plugin}"`;
  const servers = new Map();
  for (const { rel, data } of configSources(ctx, dir, '.mcp.json', manifest.mcpServers, label, 'MCP')) {
    const map = data && typeof data.mcpServers === 'object' && !Array.isArray(data.mcpServers) ? data.mcpServers : data;
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      ctx.report(`${label}: ${rel} has no MCP server map, skipped`);
      continue;
    }
    for (const [server, config] of Object.entries(map)) {
      if (!config || typeof config !== 'object' || Array.isArray(config)) continue;
      servers.set(server, { rel, config });
    }
  }
  const toolsByServer = meta.mcpTools && typeof meta.mcpTools === 'object' ? meta.mcpTools : {};
  const out = [];
  for (const [server, { rel, config }] of servers) {
    const envKeys = Object.keys(config.env && typeof config.env === 'object' ? config.env : {});
    const headerKeys = Object.keys(config.headers && typeof config.headers === 'object' ? config.headers : {});
    const transport = ['stdio', 'http', 'sse'].includes(config.type)
      ? config.type
      : config.url ? 'http' : config.command ? 'stdio' : 'unknown';
    const auth = [
      envKeys.length ? `env: ${envKeys.join(', ')}` : null,
      headerKeys.length ? `headers: ${headerKeys.join(', ')}` : null,
      config.headersHelper ? 'headers helper' : null,
      config.oauth ? 'OAuth' : null,
    ].filter(Boolean).join('; ') || 'none';
    const tools = strings(toolsByServer[server]);
    const command = str(config.command);
    const url = str(config.url);
    out.push(artifactBase(ctx, base, 'mcp', server, {
      displayName: server,
      description: str(config.description) ?? '',
      invocation: server,
      sourcePath: rel,
      githubUrl: github(rel),
      bodyRef: null,
      searchText: [server, command, url, ...tools, ...envKeys].filter(Boolean).join(' '),
      mcp: { server, source: rel, transport, command, args: strings(config.args), url, envKeys, headerKeys, auth, tools },
    }));
  }
  return out;
}

/** Writes the catalog under `outDir` (site/public). Replaces bodies/ so removed components disappear. */
export function writeCatalog(result, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const bodiesDir = path.join(outDir, 'bodies');
  fs.rmSync(bodiesDir, { recursive: true, force: true });
  fs.mkdirSync(bodiesDir, { recursive: true });
  const json = (value) => `${JSON.stringify(value)}\n`;
  fs.writeFileSync(path.join(outDir, 'index.json'), json(result.index));
  fs.writeFileSync(path.join(outDir, 'releases.json'), json(result.releases));
  fs.writeFileSync(path.join(outDir, 'stats.json'), `${JSON.stringify(result.stats, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'feed.xml'), result.feed);
  for (const [ref, content] of result.bodies) {
    const target = path.join(outDir, ref);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}
