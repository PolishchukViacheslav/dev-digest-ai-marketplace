#!/usr/bin/env node
// Structural and policy checks for the marketplace, run in CI next to `claude plugin validate`.
// `claude plugin validate` checks what Claude Code itself needs; this script checks the rules in
// docs/PLUGIN-GUIDELINES.md and docs/SECURITY.md that Claude Code does not know about.
//
// Usage: node scripts/validate-marketplace.mjs [--root <dir>] [--base <git-ref>] [--json]
//   --base  compare plugin versions with this ref (CI passes the pull request base) — a plugin whose
//           files changed must bump its version and add a CHANGELOG entry.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as parseYaml } from 'yaml';
import {
  HOOKS_FILE, MCP_FILE, checkDeclarations, configSources, hookEvents, mcpServers, permissionDeclarations,
} from './lib/hooks-mcp.mjs';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const RANGE = /^(?:[\^~]|>=|<=|>|<|=)?\s*\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?(?:\s+(?:>=|<=|>|<)\s*\d+(?:\.\d+){0,2})?$/;
const STATUSES = ['experimental', 'approved', 'default-on', 'required', 'deprecated'];
const README_SECTIONS = ['Use case', 'Components', 'Requirements', 'Installation', 'Quick start', 'Verification', 'Support'];
const REQUIRED_METADATA = ['owner', 'support', 'status', 'permissions'];
const ENTRY_COMPONENT_FIELDS = ['commands', 'agents', 'skills', 'hooks', 'outputStyles', 'themes', 'mcpServers', 'lspServers'];
const RESERVED_PREFIX = /^(claude-|anthropic-|anthropics-|cc-plugin-)/i;
const TEXT_EXT = /\.(md|json|ya?ml|mjs|cjs|js|ts|tsx|py|sh|txt|html|css)$/i;

/** Secret formats that must never appear in a plugin. Values only — a slot name like GITHUB_TOKEN is fine. */
const SECRET_PATTERNS = [
  [/\bsk-(?:ant-|or-|proj-)?[A-Za-z0-9_-]{20,}/, 'API key (sk-…)'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token (ghp_…)'],
  [/\bgithub_pat_[A-Za-z0-9_]{30,}/, 'GitHub fine-grained token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'private key'],
  [/\b(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["'][A-Za-z0-9_\-/+=]{16,}["']/i, 'literal credential assignment'],
];
const ABSOLUTE_PATH = /(?:\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\)/;
/** Terms of the repository the first components were extracted from; they mean an editorial pass was missed. */
const SOURCE_REPO_TERMS = /\b(?:reviewer-core|@devdigest\/[a-z-]+|agent-runner|server\/src|client\/src|devdigest-mcp)\b/i;
const CYRILLIC = /[\u0400-\u04FF]/;

function parseArgs(argv) {
  const args = { root: process.cwd(), base: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root') args.root = argv[++i];
    else if (argv[i] === '--base') args.base = argv[++i];
    else if (argv[i] === '--json') args.json = true;
  }
  return args;
}

function readJson(path, errors, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${label}: cannot parse JSON (${e.message})`);
    return null;
  }
}

/** Split `---\n<yaml>\n---\n<body>`; returns { data, body } or { data: null } when there is no frontmatter. */
export function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { data: null, body: text };
  return { data: parseYaml(m[1]) ?? {}, body: m[2] };
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist' || name === 'results') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function headings(md) {
  return md.split('\n').filter((l) => /^#{1,6}\s/.test(l)).map((l) => l.replace(/^#+\s*/, '').trim());
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function cmpSemver(a, b) {
  const pa = a.split(/[.-]/).slice(0, 3).map(Number);
  const pb = b.split(/[.-]/).slice(0, 3).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

export function validate({ root: rootArg, base = null }) {
  const root = resolve(rootArg);
  const errors = [];
  const warnings = [];
  const mpPath = join(root, '.claude-plugin', 'marketplace.json');
  if (!existsSync(mpPath)) return { errors: ['.claude-plugin/marketplace.json is missing'], warnings, plugins: [] };
  const mp = readJson(mpPath, errors, 'marketplace.json');
  if (!mp) return { errors, warnings, plugins: [] };

  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(mp.name ?? '') || (mp.name ?? '').includes('..')) errors.push(`marketplace.json: invalid name "${mp.name}"`);
  if (!mp.owner?.name) errors.push('marketplace.json: owner.name is required');
  if (!mp.description) warnings.push('marketplace.json: description is missing');
  if (!Array.isArray(mp.plugins)) return { errors: [...errors, 'marketplace.json: plugins must be an array'], warnings, plugins: [] };

  const plugins = new Map(); // name -> { dir, manifest, agents:Set, skills:Set }
  const seen = new Set();
  for (const entry of mp.plugins) {
    const where = `marketplace entry "${entry.name}"`;
    if (seen.has(entry.name)) errors.push(`${where}: duplicate name`);
    seen.add(entry.name);
    if (typeof entry.source !== 'string' || entry.source !== `./plugins/${entry.name}`) {
      errors.push(`${where}: source must be "./plugins/${entry.name}" (relative path to a directory named like the plugin)`);
      continue;
    }
    if ('version' in entry) errors.push(`${where}: do not set version in the marketplace entry; plugin.json is the source of truth`);
    for (const f of ENTRY_COMPONENT_FIELDS) if (f in entry) errors.push(`${where}: component field "${f}" belongs in plugin.json`);
    const dir = join(root, 'plugins', entry.name);
    if (!existsSync(dir)) {
      errors.push(`${where}: directory plugins/${entry.name} does not exist`);
      continue;
    }
    const manifestPath = join(dir, '.claude-plugin', 'plugin.json');
    if (!existsSync(manifestPath)) {
      errors.push(`plugins/${entry.name}: .claude-plugin/plugin.json is missing`);
      continue;
    }
    const manifest = readJson(manifestPath, errors, `plugins/${entry.name}/.claude-plugin/plugin.json`);
    if (!manifest) continue;
    plugins.set(entry.name, { dir, manifest, agents: new Set(), skills: new Set() });
  }

  // Directories under plugins/ that the catalog forgot.
  if (existsSync(join(root, 'plugins'))) {
    for (const name of readdirSync(join(root, 'plugins'))) {
      if (statSync(join(root, 'plugins', name)).isDirectory() && !seen.has(name)) errors.push(`plugins/${name}: not listed in marketplace.json`);
    }
  }

  for (const [name, p] of plugins) {
    const m = p.manifest;
    const at = `plugins/${name}`;
    if (m.name !== name) errors.push(`${at}: plugin.json name "${m.name}" must equal the directory and entry name "${name}"`);
    if (RESERVED_PREFIX.test(name)) errors.push(`${at}: name uses a prefix reserved by Claude Code`);
    if (!SEMVER.test(m.version ?? '')) errors.push(`${at}: version "${m.version}" is not SemVer MAJOR.MINOR.PATCH`);
    if (!m.description) errors.push(`${at}: description is required`);
    if (!m.author?.name) errors.push(`${at}: author.name is required`);
    if (!m.license) errors.push(`${at}: license is required`);
    if (!Array.isArray(m.keywords) || m.keywords.length === 0) errors.push(`${at}: keywords are required`);
    for (const k of REQUIRED_METADATA) if (m.metadata?.[k] == null) errors.push(`${at}: metadata.${k} is required`);
    if (m.metadata?.status && !STATUSES.includes(m.metadata.status)) errors.push(`${at}: metadata.status must be one of ${STATUSES.join(', ')}`);
    if (m.metadata?.status === 'deprecated' && !m.metadata?.deprecation?.replacement) errors.push(`${at}: a deprecated plugin needs metadata.deprecation.replacement`);
    if (m.metadata?.status === 'required' && (m.keywords ?? []).includes('workflow')) errors.push(`${at}: a generative workflow plugin must not be "required"`);
    if (m.metadata?.permissions && !Array.isArray(m.metadata.permissions.secrets)) errors.push(`${at}: metadata.permissions.secrets must list secret slot names (empty array when none)`);

    // Docs
    const readme = join(p.dir, 'README.md');
    if (!existsSync(readme)) errors.push(`${at}: README.md is missing`);
    else {
      const hs = headings(readFileSync(readme, 'utf8'));
      for (const s of README_SECTIONS) if (!hs.some((h) => h.toLowerCase() === s.toLowerCase())) errors.push(`${at}/README.md: missing "## ${s}" section`);
    }
    const changelog = join(p.dir, 'CHANGELOG.md');
    if (!existsSync(changelog)) errors.push(`${at}: CHANGELOG.md is missing`);
    else if (m.version && !new RegExp(`^## \\[${m.version.replace(/\./g, '\\.')}\\]`, 'm').test(readFileSync(changelog, 'utf8'))) {
      errors.push(`${at}/CHANGELOG.md: no "## [${m.version}]" entry for the manifest version`);
    }
    if (!existsSync(join(p.dir, 'COMPATIBILITY.md'))) errors.push(`${at}: COMPATIBILITY.md is missing`);

    // Components
    const skillsDir = join(p.dir, 'skills');
    if (existsSync(skillsDir)) {
      for (const s of readdirSync(skillsDir)) {
        const file = join(skillsDir, s, 'SKILL.md');
        if (!existsSync(file)) {
          if (statSync(join(skillsDir, s)).isDirectory()) errors.push(`${at}/skills/${s}: SKILL.md is missing`);
          continue;
        }
        p.skills.add(s);
        let fm;
        try {
          fm = frontmatter(readFileSync(file, 'utf8'));
        } catch (e) {
          errors.push(`${at}/skills/${s}/SKILL.md: invalid frontmatter (${e.message})`);
          continue;
        }
        if (!fm.data) { errors.push(`${at}/skills/${s}/SKILL.md: frontmatter is missing`); continue; }
        if (fm.data.name !== s) errors.push(`${at}/skills/${s}/SKILL.md: frontmatter name "${fm.data.name}" must equal the directory name`);
        if (!fm.data.description) errors.push(`${at}/skills/${s}/SKILL.md: description is required`);
        const hs = fm.body.split('\n').filter((l) => /^#{1,2}\s/.test(l));
        if (!hs.some((l) => /^#\s/.test(l)) || !hs.some((l) => /^##\s/.test(l))) errors.push(`${at}/skills/${s}/SKILL.md: needs a "# Title" and at least one "##" section`);
        if (!/^##\s+When to use\b/m.test(fm.body)) errors.push(`${at}/skills/${s}/SKILL.md: missing "## When to use" section with example requests`);
      }
    }
    const agentsDir = join(p.dir, 'agents');
    if (existsSync(agentsDir)) {
      for (const f of readdirSync(agentsDir).filter((f) => f.endsWith('.md'))) {
        const a = f.replace(/\.md$/, '');
        p.agents.add(a);
        let fm;
        try {
          fm = frontmatter(readFileSync(join(agentsDir, f), 'utf8'));
        } catch (e) {
          errors.push(`${at}/agents/${f}: invalid frontmatter (${e.message})`);
          continue;
        }
        if (!fm.data) { errors.push(`${at}/agents/${f}: frontmatter is missing`); continue; }
        if (fm.data.name !== a) errors.push(`${at}/agents/${f}: frontmatter name "${fm.data.name}" must equal the file name`);
        if (!fm.data.description) errors.push(`${at}/agents/${f}: description is required`);
        if (!fm.data.tools) errors.push(`${at}/agents/${f}: an explicit tools list is required`);
      }
    }

    // Hooks and MCP servers run code, so metadata.permissions says what each one changes, sends or reads.
    const report = (message) => errors.push(message);
    const relPath = (full) => relative(root, full).split(sep).join('/');
    const sources = (defaultFile, declared, kind) => configSources({ dir: p.dir, defaultFile, declared, kind, rel: relPath, report, label: at });
    const events = hookEvents(sources(HOOKS_FILE, m.hooks, 'hooks'), { report, label: at });
    const servers = mcpServers(sources(MCP_FILE, m.mcpServers, 'MCP'), { report, label: at });
    for (const e of checkDeclarations({ events, servers, declarations: permissionDeclarations(m.metadata?.permissions) })) errors.push(`${at}: ${e}`);

    // Evals
    const evalsDir = join(p.dir, 'evals');
    const tags = new Set();
    let cases = 0;
    for (const f of walk(evalsDir).filter((f) => f.endsWith(`${sep}prompt.md`))) {
      cases++;
      try {
        for (const t of frontmatter(readFileSync(f, 'utf8')).data?.tags ?? []) tags.add(t);
      } catch (e) {
        errors.push(`${relative(root, f)}: invalid frontmatter (${e.message})`);
      }
    }
    if (cases === 0) errors.push(`${at}: evals/ has no eval cases`);
    if (!tags.has('smoke')) errors.push(`${at}: needs an eval case tagged "smoke"`);
    if (!tags.has('negative')) errors.push(`${at}: needs an eval case tagged "negative"`);

    // Content policy: secrets, absolute paths, files outside the plugin, extraction leftovers.
    for (const file of walk(p.dir).filter((f) => TEXT_EXT.test(f))) {
      const rel = relative(root, file);
      const text = readFileSync(file, 'utf8');
      const isNotice = /THIRD_PARTY_NOTICES\.md$/.test(file);
      for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) errors.push(`${rel}: looks like a ${what}`);
      if (ABSOLUTE_PATH.test(text)) errors.push(`${rel}: absolute user path (${text.match(ABSOLUTE_PATH)[0]}); use \${CLAUDE_PLUGIN_ROOT} or \${CLAUDE_SKILL_DIR}`);
      if (!isNotice && !rel.includes(`${sep}evals${sep}`)) {
        // Markdown links and plugin-root paths must stay inside the plugin. Code samples such as
        // `import x from '../lib'` inside a skill are examples for the user's code and are fine.
        for (const [, target] of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
          if (/^[a-z]+:/i.test(target) || target.startsWith('/') || target.startsWith('$')) continue;
          const resolved = resolve(dirname(file), target);
          if (!resolved.startsWith(p.dir + sep) && resolved !== p.dir) errors.push(`${rel}: link "${target}" points outside the plugin; installed plugins live in a cache and cannot see it`);
        }
        if (/\$\{CLAUDE_PLUGIN_ROOT\}\/\.\.\//.test(text)) errors.push(`${rel}: \${CLAUDE_PLUGIN_ROOT}/../ climbs out of the plugin`);
        if (/\.claude\/skills\//.test(text)) errors.push(`${rel}: references a repository's .claude/skills/ — installed plugins cannot see it; use a namespaced skill`);
        if (SOURCE_REPO_TERMS.test(text)) errors.push(`${rel}: source-repository specific term "${text.match(SOURCE_REPO_TERMS)[0]}"`);
      }
      if (file.endsWith('.env') || /\.env\.[a-z]+$/.test(file)) errors.push(`${rel}: environment files are not allowed in a plugin`);
    }
  }

  // Dependencies: known, valid ranges, used through their namespace, no cycles.
  const graph = new Map();
  for (const [name, p] of plugins) {
    const deps = [];
    for (const d of p.manifest.dependencies ?? []) {
      const depName = typeof d === 'string' ? d.split('@')[0] : d.name;
      const marketplace = typeof d === 'string' ? d.split('@')[1] : d.marketplace;
      if (marketplace && marketplace !== mp.name) errors.push(`plugins/${name}: dependency "${depName}" is in another marketplace (${marketplace}); record an allowCrossMarketplaceDependenciesOn decision first`);
      else if (!plugins.has(depName)) errors.push(`plugins/${name}: dependency "${depName}" is not a plugin of this marketplace`);
      if (typeof d === 'object' && d.version && !RANGE.test(d.version)) errors.push(`plugins/${name}: dependency "${depName}" has an invalid version range "${d.version}"`);
      if (typeof d === 'string' || !d.version) warnings.push(`plugins/${name}: dependency "${depName}" has no version range; any release will be accepted`);
      deps.push(depName);
      const allText = walk(join(p.dir, 'agents')).concat(walk(join(p.dir, 'skills'))).concat([join(p.dir, 'README.md')])
        .filter((f) => existsSync(f) && TEXT_EXT.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
      if (plugins.has(depName) && !allText.includes(`${depName}:`)) warnings.push(`plugins/${name}: declares "${depName}" but never refers to it as "${depName}:<component>"`);
      if (plugins.has(depName)) {
        for (const a of plugins.get(depName).agents) {
          if (new RegExp(`subagent_type["']?\\s*[:=]\\s*["']?${a}\\b`).test(allText)) errors.push(`plugins/${name}: dispatches "${a}" without its namespace; use "${depName}:${a}"`);
        }
      }
    }
    graph.set(name, deps);
  }
  const state = new Map();
  const visit = (n, path) => {
    if (state.get(n) === 'done') return;
    if (state.get(n) === 'visiting') { errors.push(`dependency cycle: ${[...path, n].join(' -> ')}`); return; }
    state.set(n, 'visiting');
    for (const d of graph.get(n) ?? []) if (graph.has(d)) visit(d, [...path, n]);
    state.set(n, 'done');
  };
  for (const n of graph.keys()) visit(n, []);

  // English only: every text file in the repository (PR descriptions and UI included).
  for (const file of walk(root).filter((f) => TEXT_EXT.test(f) && !/package-lock\.json$/.test(f))) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const i = lines.findIndex((l) => CYRILLIC.test(l));
    if (i >= 0) errors.push(`${relative(root, file)}:${i + 1}: non-English text; everything in this repository is in English`);
  }

  // Version bump against the base ref.
  if (base) {
    for (const [name, p] of plugins) {
      let changed = '';
      try {
        changed = git(root, ['diff', '--name-only', `${base}...HEAD`, '--', `plugins/${name}`]);
      } catch (e) {
        errors.push(`cannot diff against ${base}: ${e.message.split('\n')[0]}`);
        break;
      }
      const relevant = changed.split('\n').filter((f) => f && !f.endsWith('evals/REPORT.md'));
      if (relevant.length === 0) continue;
      let baseManifest = null;
      try {
        baseManifest = JSON.parse(git(root, ['show', `${base}:plugins/${name}/.claude-plugin/plugin.json`]));
      } catch {
        baseManifest = null; // new plugin
      }
      if (baseManifest && baseManifest.version === p.manifest.version) {
        errors.push(`plugins/${name}: files changed (${relevant.length}) but version is still ${p.manifest.version}; bump it (users keep their cached copy otherwise)`);
        continue;
      }
      if (baseManifest && SEMVER.test(baseManifest.version) && SEMVER.test(p.manifest.version ?? '') && cmpSemver(p.manifest.version, baseManifest.version) < 0) {
        errors.push(`plugins/${name}: version went down from ${baseManifest.version} to ${p.manifest.version}`);
      }
      // A new version ships with the eval evidence for that version (docs/RELEASES.md#release-a-plugin).
      const report = join(p.dir, 'evals', 'REPORT.md');
      if (!existsSync(report)) {
        errors.push(`plugins/${name}: version ${p.manifest.version} needs evals/REPORT.md (run the evals, then scripts/eval-report.mjs)`);
        continue;
      }
      const fm = frontmatter(readFileSync(report, 'utf8')).data ?? {};
      if (String(fm.version) !== p.manifest.version) errors.push(`plugins/${name}/evals/REPORT.md is for version ${fm.version}, manifest is ${p.manifest.version}`);
      else if (fm.partial === true || Number(fm.passed) !== Number(fm.cases)) errors.push(`plugins/${name}/evals/REPORT.md: ${fm.passed}/${fm.cases} cases passed${fm.partial ? ' (partial run)' : ''}`);
    }
  }

  return { errors, warnings, plugins: [...plugins.keys()] };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const result = validate(args);
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Checked ${result.plugins.length} plugin(s): ${result.plugins.join(', ') || '—'}`);
    for (const w of result.warnings) console.log(`warning: ${w}`);
    for (const e of result.errors) console.log(`error:   ${e}`);
    console.log(result.errors.length ? `\n${result.errors.length} error(s)` : '\nMarketplace checks passed');
  }
  process.exit(result.errors.length ? 1 : 0);
}
