# Catalog site specification

Status: Approved · Owner: Platform Engineering · Code: `site/`, `scripts/build-index.mjs`, `scripts/lib/`

The catalog is a static website, published on GitHub Pages at
`https://polishchukviacheslav.github.io/dev-digest-ai-marketplace/`, that lets an engineer find a plugin, skill, agent,
command, hook or MCP server of this marketplace, read what it does and what it is allowed to touch, and copy the exact
command that installs it.

## 1. Goals

- **G1 — Find.** Fuzzy, prefix-aware full-text search over names, descriptions, keywords, READMEs and skill/agent
  bodies, with filters by type, keyword and author. Runs fully in the browser.
- **G2 — Decide.** Every plugin and component has a detail page with the facts a reviewer needs before installing:
  version, status, owner, support channel, compatibility, permissions, secret slots, dependencies, dependents, last
  eval, exact source commit, deprecation notice.
- **G3 — Install.** Every card and detail page offers a one-click copy of the install command. The Claude Code CLI stays
  the only install path.
- **G4 — Follow changes.** A release feed (page + RSS 2.0) built from each plugin's `CHANGELOG.md` and the release tags.
- **G5 — Zero operations.** No server, no database, no secrets at runtime. The index is generated at build time from
  the repository and deployed as static files.

## 2. Non-goals (v1)

- No backend, accounts, ratings, comments, download counters or install telemetry. The site sends no analytics and
  loads no third-party resources (fonts are self-hosted).
- The site never installs, updates or removes anything. The CLI (`/plugin …`, `claude plugin …`) is the install path.
- Claude Code remains the source of truth for what is installed on a machine. The site only shows how to check it
  (`claude plugin list --json`).
- No editing of catalog content from the site. Content changes go through pull requests.
- No server-side rendering, no history-API routing (GitHub Pages has no rewrite rules).

## 3. Routes

Hash routing, so every route is a deep link that works on GitHub Pages under any base path.

| Route | Page |
|---|---|
| `#/` | Home |
| `#/search?q=<text>&kind=<k1,k2>&kw=<kw1,kw2>&author=<name>&sort=<relevance\|name\|updated>` | Search (all parameters optional and shareable) |
| `#/plugin/<name>` | Plugin detail |
| `#/artifact/<id>` | Component detail, `<id>` = `<kind>:<plugin>:<name>` (URL-encoded) |
| `#/whats-new` | Release feed |
| `#/getting-started` | How to connect the marketplace |
| anything else | Not found page with a link home |

## 4. Build and deploy pipeline

```text
repo (marketplace.json, plugins/*) ──► scripts/build-index.mjs ──► site/public/{index,releases,stats}.json
                                                                 ├─ site/public/bodies/*.md
                                                                 └─ site/public/feed.xml
site/src + site/public ──► vite build ──► site/dist/ ──► GitHub Pages
```

1. `npm ci` at the root (dependency: `yaml`).
2. `npm run build:index` — reads the repository and git metadata, writes the generated files listed above.
3. `cd site && npm ci && npm run typecheck && npm test -- --run && npm run build:site` → `site/dist/`.
4. The Pages workflow uploads `site/dist/`. CI fetches full history and tags (`fetch-depth: 0`) so commit and tag data is
   real.

Rules:

- Generated JSON, `bodies/`, `feed.xml` and `site/dist/` are never committed (`.gitignore`).
- Only real repository data reaches the built site. Test fixtures live inside the test files or in temporary
  directories created by the tests.
- `vite.config.ts` uses `base: './'`, so the same build works at any path.
- Environment overrides for the generator: `SITE_URL` (public URL used in the RSS feed), `REPO_URL` (GitHub URL used
  for source links), `SOURCE_DATE_EPOCH` (fixed `generatedAt` for reproducible builds).

### 4.1 Generator behaviour

| Situation | Result |
|---|---|
| `marketplace.json` missing or invalid JSON | exit 1, message names the file and the parse error |
| A marketplace entry with a relative `source` that does not exist | exit 1, message names the entry and the path |
| A plugin directory without `.claude-plugin/plugin.json`, or invalid JSON in it | exit 1, message names the file |
| A marketplace entry with a remote source (GitHub, git URL, npm) | warning, plugin skipped (cannot be indexed from this repo) |
| A component with broken YAML frontmatter, or a broken `hooks.json` / `.mcp.json` | warning on stderr, that component skipped, build continues |
| A hook handler or MCP server without its `metadata.permissions` declaration | warning, component indexed with `sideEffects` / `auth` / `dataAccessed` `null` (the validator fails the pull request) |
| Missing `README.md`, `CHANGELOG.md`, `COMPATIBILITY.md` or `evals/REPORT.md` | field is `null` / empty, build continues |
| `plugins` list empty | valid empty index; the site shows empty states |
| No git history or no tags | `sourceCommit`, `marketplace.commit`, `tag` and `sha` are `null` |

## 5. Index files

All files are UTF-8 JSON written to `site/public/`. `schemaVersion` changes on any breaking change; it is `2` since
`mcp.auth` became the declared text (the names the config references moved to `mcp.credentials`).

### 5.1 `index.json`

```ts
interface CatalogIndex {
  schemaVersion: 2;
  generatedAt: string;                 // ISO 8601
  marketplace: {
    name: string;                      // "dev-digest-ai-marketplace"
    description: string | null;
    owner: { name: string; url: string | null; email: string | null } | null;
    repoUrl: string;                   // https://github.com/<owner>/<repo>
    repoSlug: string | null;           // "<owner>/<repo>" for `/plugin marketplace add`
    siteUrl: string;
    commit: string | null;             // HEAD of the marketplace repo at build time
    commitDate: string | null;
  };
  plugins: PluginRecord[];
  artifacts: ArtifactRecord[];         // skills, agents, commands, hooks, MCP servers
  warnings: string[];                  // what the generator skipped, for maintainers
}

type Kind = 'plugin' | 'skill' | 'agent' | 'command' | 'hook' | 'mcp';
type Status = 'experimental' | 'approved' | 'default-on' | 'required' | 'deprecated' | 'unknown';

interface BaseRecord {
  id: string;                          // "plugin:<name>" or "<kind>:<plugin>:<name>"
  kind: Kind;
  name: string;
  displayName: string;
  description: string;
  plugin: string;                      // owning plugin (itself for a plugin)
  keywords: string[];                  // plugin.json keywords (components inherit them)
  author: string;
  version: string | null;              // plugin version (components inherit it)
  status: Status;
  updated: string | null;              // source commit date, else newest CHANGELOG date
  installCommand: string;              // "/plugin install <plugin>@<marketplace>"
  sourcePath: string;                  // repo-relative path
  githubUrl: string;                   // tree/blob URL on the default branch
  bodyRef: string | null;              // "bodies/<id with ':' written as '__'>.md"
  searchText: string;                  // plain text of the body, capped at 20 000 chars, for search only
}

interface PluginRecord extends BaseRecord {
  kind: 'plugin';
  cliInstallCommand: string;           // "claude plugin install <plugin>@<marketplace> --scope project"
  category: string | null;             // marketplace entry
  tags: string[];                      // marketplace entry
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
  networkHosts: string[];              // plugin.json `network.hosts`
  dependencies: Array<{
    name: string; range: string | null; marketplace: string | null;
    inMarketplace: boolean; resolvedVersion: string | null; satisfied: boolean | null;
  }>;
  dependents: Array<{ name: string; range: string | null }>;
  lastEval: {
    version: string | null; date: string | null; passed: number | null; cases: number | null;
    isCurrent: boolean;                // report version equals the manifest version
    reportUrl: string;
  } | null;
  sourceCommit: { sha: string; date: string; url: string } | null;
  components: Record<'skill' | 'agent' | 'command' | 'hook' | 'mcp', number>;
  artifactIds: string[];
}

interface ArtifactRecord extends BaseRecord {
  kind: 'skill' | 'agent' | 'command' | 'hook' | 'mcp';
  pluginDisplayName: string;
  invocation: string | null;           // "/<plugin>:<skill>", "<plugin>:<agent>", hook event, MCP server
  skill?: { triggers: string[]; scripts: string[]; references: string[]; otherFiles: string[];
           allowedTools: string[] };
  agent?: { role: string | null; tools: string[]; accessMode: 'read-only' | 'read-write'; inheritsAllTools: boolean;
            runsShell: boolean; model: string | null };
  command?: { argumentHint: string | null; allowedTools: string[]; model: string | null };
  hook?: { event: string; source: string;
           handlers: Array<{ matcher: string | null; type: string; command: string | null; timeout: number | null;
                             sideEffects: string | null }> };        // declared; null when undeclared
  mcp?: { server: string; source: string; transport: 'stdio' | 'http' | 'sse' | 'unknown';
          command: string | null; args: string[]; url: string | null;
          envKeys: string[]; headerKeys: string[];
          credentials: string;                 // what the config references: "none", "env: A, B", "headers: X"
          auth: string | null; dataAccessed: string | null;   // declared; null when undeclared
          tools: string[] };                   // declared; empty = discovered at runtime
}
```

Derivation rules:

- **Plugin identity** — the marketplace entry `name` is the install key. `displayName`, `description`, `version`,
  `author`, `keywords`, `license`, `engines`, `dependencies` and `metadata` come from `plugin.json`.
- **Skills** — `skills/<dir>/SKILL.md`: frontmatter `name` (falls back to the directory), `description`,
  `allowed-tools`; `triggers` = list items under `## When to use`; `scripts` / `references` = files under those
  sub-directories (recursive, relative to the skill directory); `otherFiles` = every other supporting file. Title = first `# ` heading, else the name.
- **Agents** — `agents/*.md`: frontmatter `name`, `description`, `tools` (comma string or list), `model`.
  `accessMode` is `read-write` when the tools include `Write`, `Edit`, `MultiEdit` or `NotebookEdit`, or when `tools`
  is absent (the agent inherits every tool); otherwise `read-only`. `runsShell` flags `Bash`. `role` = first paragraph
  of the body.
- **Commands** — `commands/*.md`: frontmatter `description`, `argument-hint`, `allowed-tools`, `model`.
- **Hooks** — `hooks/hooks.json` plus `plugin.json` `hooks` (path or inline). One artifact per event; handlers list
  matcher, type and command from the config, and `sideEffects` from `plugin.json` `metadata.permissions.hooks`: the
  entry with the handler's exact `matcher`, else the entry for the event without a matcher, else `null`.
- **MCP servers** — `.mcp.json` plus `plugin.json` `mcpServers` (path or inline), accepting both
  `{ "mcpServers": { … } }` and a bare map. One artifact per server. Only environment and header **names** are kept,
  never values; `credentials` summarises them (`none`, `env: A, B`, `headers: X`, `OAuth`). `auth`, `dataAccessed` and
  `tools` come from the `metadata.permissions.mcp` entry whose `server` matches. Claude Code discovers MCP tools at
  runtime, so `tools` is empty when the entry does not list them.
- **Declarations** — the shape of `metadata.permissions.hooks` / `.mcp` and the validator rules are in
  [PLUGIN-GUIDELINES.md](PLUGIN-GUIDELINES.md#hooks-and-mcp-servers). The validator and the generator read hooks, MCP
  servers and declarations through one module, `scripts/lib/hooks-mcp.mjs`.
- **Compatibility label** — `Claude Code <engines.claude-code>`, else the first line of `COMPATIBILITY.md` that
  mentions a version, else `unknown`.
- **Last eval** — frontmatter of `evals/REPORT.md` (`version`, `date`, `passed`, `cases`).
- **Source commit** — `git log -1 --format=%H|%cI -- plugins/<name>`.
- **Dependencies** — `plugin.json` `dependencies` (string or `{ name, version, marketplace }`), resolved against the
  marketplace: `inMarketplace`, `resolvedVersion` (the dependency's manifest version) and `satisfied` (SemVer range
  check). `dependents` is the reverse edge set.

### 5.2 `releases.json`

```ts
interface ReleasesFile {
  schemaVersion: 2;
  generatedAt: string;
  releases: Array<{
    id: string;                        // "<plugin>@<version>"
    plugin: string;
    pluginDisplayName: string;
    version: string;
    date: string | null;               // from "## [x.y.z] - YYYY-MM-DD"
    summary: string;                   // first bullet (plain text) of the entry
    notes: string;                     // markdown of the entry
    tag: string | null;                // "<plugin>--v<version>" when the tag exists, else null
    sha: string | null;                // commit the tag points to
    tagDate: string | null;
    url: string | null;                // GitHub tree URL of the tag
    isCurrent: boolean;                // equals the plugin's manifest version
  }>;                                  // newest first (date, then SemVer)
}
```

`## [Unreleased]` sections are not releases and are skipped.

### 5.3 `stats.json`

```ts
interface StatsFile {
  schemaVersion: 2;
  generatedAt: string;
  marketplace: { name: string; commit: string | null; commitDate: string | null };
  counts: Record<Kind, number>;
  statuses: Partial<Record<Status, number>>;   // plugins per status
  releases: number;
  warnings: number;
}
```

### 5.4 `bodies/<id>.md`

Markdown with frontmatter removed: a plugin's `README.md` (`plugin__<name>.md`), its `COMPATIBILITY.md`
(`plugin__<name>__compatibility.md`), each `SKILL.md`, agent and command body. `:` in an id is written as `__` so the
file name is valid on every file system. The exact path is always taken from `bodyRef`.

### 5.5 `feed.xml`

RSS 2.0. Channel: marketplace name, site URL, description, `lastBuildDate`. One `<item>` per release (newest first, at
most 50): title `<displayName> v<version>`, link `<siteUrl>#/plugin/<name>`, `guid isPermaLink="false"` =
`<plugin>@<version>`, `pubDate` (RFC 822), `category` = plugin, description = summary. All text is XML-escaped.

## 6. Search behaviour

- Engine: MiniSearch, built in the browser from `index.json` once per page load.
- Fields and boosts: `name` ×4, `displayName` ×3, `keywords` ×2, `description` ×1.5, `searchText` (README / SKILL.md /
  agent / command body) ×1.
- Options: prefix matching on every term; fuzzy matching (edit distance 20 % of the term length) for terms of 4+
  characters. Terms combine with AND; when AND finds nothing the query re-runs with OR.
- Empty query lists the whole catalog.
- Filters: type (multi-select), keyword (multi-select, match any), author (single). Counts shown next to each filter
  value are computed over the current query's matches.
- Sort: relevance (score, then name), name (A–Z), recently updated (`updated` desc).
- Query, filters and sort live in the URL, so a filtered search is a deep link.
- The header search box and the hero search box navigate to the search page as the user types.
- Command palette (`⌘K` / `Ctrl+K`, `Esc` to close): the same engine, top 8 results, arrow keys + Enter to open.

## 7. Detail pages

### 7.1 Plugin

Back link · name · version badge · compatibility badge · status badge · description · author and last update ·
deprecation notice (since, supported until, replacement link) when `status` is `deprecated` or `deprecation` is set ·
install command `/plugin install <name>@dev-digest-ai-marketplace` and the CLI form
`claude plugin install <name>@dev-digest-ai-marketplace --scope project`, each with Copy · View on GitHub ↗ · facts
(owner, backup owner, support, status, compatibility, last eval, exact source commit linked to GitHub, license,
category) · permissions (filesystem, shell, network, secret slots) · composition grouped by kind · dependency graph:
transitive dependencies with ranges and resolved versions, the plugin, and its dependents · README · Changelog (from
`releases.json`, with tag and commit) · Compatibility notes (`COMPATIBILITY.md`).

### 7.2 Component (per kind)

Common: breadcrumb `Catalog / <plugin> / <component>` · kind badge · name · invocation · description · parent plugin
install command with Copy · View source ↗ · rendered documentation when the component has a body.

| Kind | Extra fields |
|---|---|
| skill | trigger examples (`## When to use`), scripts, references, allowed tools |
| agent | role, tools, access mode (read-only / read-write), runs shell, model |
| command | argument hint, allowed tools, model |
| hook | event; per handler: matcher, command (with type and timeout), side effects (declared) · declared in |
| mcp | server, transport, command or URL, auth (declared), data accessed (declared), tools (declared, else "discovered at runtime"), credentials in the config (env and header names only) · declared in |

When `metadata.permissions` has no entry for a field marked "declared", the page shows "not declared in plugin.json
(metadata.permissions)" in the warning colour instead of an empty value.

### 7.3 Getting started

The install, project-scope and update commands use the entry-point plugin as the example: the first plugin (in
marketplace order) that has dependencies, is not a dependency of any other plugin and is not deprecated; else the first
plugin that is not deprecated; else the first plugin; `<plugin>` for an empty catalog. The project-scope text matches the
README: `--scope project` writes `.claude/settings.json`, which is committed, and collaborators who trust the repository
are prompted to install the same marketplace and plugin.

## 8. Extra features (static, no backend)

- RSS feed of releases (`feed.xml`), linked from What's new.
- Dependency graph per plugin.
- Copy install on every card and detail page; toast "Copied to clipboard".
- Deep links for every page and every search state.
- Last-eval badge, with a warning style when the report is for an older version.
- Deprecation notice with the replacement plugin.

## 9. Internationalisation

- The site is English-only in v1. Every user-visible string (labels, headings, placeholders, `aria-label`s, toasts,
  empty states) lives in `site/src/i18n/en.ts`. Components never hard-code UI text. A test fails when a component
  contains literal JSX text or a literal `aria-label` / `placeholder` / `title` / `alt`.
- Catalog content (names, descriptions, READMEs) is shown as authored.

## 10. Accessibility and security

- Semantic landmarks (`header`, `main`, `nav`, `aside`), one `h1` per page, visible focus outlines.
- Every icon-only button has an `aria-label`. The palette is a `role="dialog"` with `aria-modal`, focus moves into it
  and back to the trigger on close. The toast is a `role="status"` live region.
- Colour contrast follows the design tokens; the theme is dark by default, light is optional and remembered in
  `localStorage` (`catalog-theme`). Reads and writes are wrapped so a blocked storage never breaks the page.
- Responsive from 360 px: the search sidebar collapses above results, grids reflow.
- Repository content is untrusted: markdown is rendered with `marked` and **always** sanitised with DOMPurify. Links to
  other sites open in a new tab with `rel="noopener noreferrer"`; relative links are rewritten to the file on GitHub.
- A ```` ```mermaid ```` block is not drawn (the mermaid library is too heavy for the catalog). It renders as a block
  labelled "Diagram" with the source collapsed in `<details>` and a link "View the rendered diagram on GitHub" to the
  document on GitHub (built from `marketplace.repoUrl`), which renders it. The block goes through DOMPurify like the
  rest of the body; the diagram source stays text.

## 11. Acceptance criteria

Priority: M = must, S = should. Verification: T = automated test, B = build/CI check, R = review/manual.

| ID | Criterion (EARS) | P | V |
|---|---|---|---|
| SITE-AC1 | WHEN `npm run build:index` runs THE generator SHALL write `index.json`, `releases.json`, `stats.json`, `bodies/*.md` and `feed.xml` under `site/public/` using only data read from the repository and git. | M | T |
| SITE-AC2 | IF `marketplace.json` or a `plugin.json` is not valid JSON THEN THE generator SHALL exit with code 1 and print the file path and the parse error. | M | T |
| SITE-AC3 | IF a marketplace entry's relative `source` does not exist THEN THE generator SHALL exit with code 1 and name the entry and the path. | M | T |
| SITE-AC4 | IF a component has unparseable frontmatter (or `hooks.json` / `.mcp.json` is invalid) THEN THE generator SHALL print a warning, skip that component and finish successfully. | M | T |
| SITE-AC5 | WHILE the marketplace lists no plugins THE generator SHALL write a valid empty index AND THE site SHALL show the empty-catalog state with links to Getting started and CONTRIBUTING.md. | M | T |
| SITE-AC6 | THE generator SHALL give each component the id `<kind>:<plugin>:<name>` and each plugin the id `plugin:<name>`, and every record SHALL carry `installCommand` = `/plugin install <plugin>@<marketplace>`. | M | T |
| SITE-AC7 | WHEN a release tag `<plugin>--v<version>` exists THE release entry SHALL carry the tag name and its commit SHA; otherwise `tag` SHALL be `null`. | M | T |
| SITE-AC8 | THE generator SHALL resolve each dependency against the marketplace (presence, resolved version, range satisfied) and SHALL list the reverse edges as `dependents`. | M | T |
| SITE-AC9 | THE generator SHALL derive an agent's access mode as `read-write` when its tools include a write tool or are omitted, and `read-only` otherwise. | M | T |
| SITE-AC10 | THE generator SHALL never copy environment or header values of an MCP server into the index, only their names. | M | T |
| SITE-AC11 | WHEN a user types a query THE site SHALL return matches from names, descriptions, keywords and markdown bodies, tolerating one typo in terms of 4+ characters and matching prefixes. | M | T |
| SITE-AC12 | WHEN filters (type, keyword, author) or a sort are chosen THE site SHALL update the results and the URL; WHEN nothing matches THE site SHALL show "Nothing found" with a Reset filters button. | M | T |
| SITE-AC13 | WHEN the user opens any route listed in §3 directly THE site SHALL render that page (deep link), and an unknown route SHALL render the not-found page. | M | T |
| SITE-AC14 | WHEN the user activates a Copy control THE site SHALL write the exact command to the clipboard and show the toast "Copied to clipboard". | M | T |
| SITE-AC15 | THE site SHALL render every markdown body through DOMPurify, so `<script>` elements, event-handler attributes and `javascript:` URLs never reach the DOM. | M | T |
| SITE-AC16 | THE plugin page SHALL show version, owner, support, status, compatibility, last eval, source commit link, dependencies and dependents, composition by kind, permissions and secret slots, README, changelog, both install commands, and a deprecation notice when deprecated. | M | T, R |
| SITE-AC17 | THE component page SHALL show the per-kind fields of §7.2 and the parent plugin's install command. | M | T, R |
| SITE-AC18 | WHEN the user presses `⌘K` / `Ctrl+K` THE site SHALL open the command palette; WHEN the user presses `Esc` THE palette SHALL close; WHEN nothing matches it SHALL say "Nothing found". | M | T |
| SITE-AC19 | THE site SHALL default to the dark theme and, WHEN the user toggles the theme, SHALL persist the choice in `localStorage`. | S | T |
| SITE-AC20 | THE site SHALL keep every user-visible string in `site/src/i18n/en.ts`; a test SHALL fail on literal UI text in components. | M | T |
| SITE-AC21 | The What's new page SHALL list releases newest first and link the RSS feed; `feed.xml` SHALL be valid RSS 2.0 with one item per release. | M | T |
| SITE-AC22 | The Getting started page SHALL show the three steps (add marketplace, install plugin, reload), `claude plugin list --json`, how to turn on auto-update, and the difference between a marketplace update and a plugin update, each command with Copy, using the entry-point plugin of §7.3 as the example. | M | T, R |
| SITE-AC23 | THE build SHALL use `base: './'` and hash routing so `site/dist/` works under `/dev-digest-ai-marketplace/` without server rewrites. | M | B |
| SITE-AC24 | Generated index files and `site/dist/` SHALL NOT be committed. | M | B |
| SITE-AC25 | `npm run typecheck` and the test suites of the root and `site/` SHALL pass in CI. | M | B |
| SITE-AC26 | The site, generator and this spec SHALL contain English text only. | M | B |
| SITE-AC27 | Every interactive control SHALL be reachable by keyboard and have an accessible name; the layout SHALL work from 360 px wide. | S | R |
| SITE-AC28 | THE generator SHALL give each hook handler the `sideEffects` and each MCP server the `auth`, `dataAccessed` and `tools` declared in `metadata.permissions`, and SHALL warn about a hook or server without a declaration. | M | T |
| SITE-AC29 | THE hook page SHALL show event, matcher, command and side effects, and THE MCP page SHALL show transport, command or URL, auth, data accessed and tools (or "discovered at runtime"); an undeclared field SHALL say "not declared". | M | T |
| SITE-AC30 | WHEN a markdown body contains a ```` ```mermaid ```` block THE site SHALL render it as a "Diagram" block with the source collapsed and a link to the document on GitHub, sanitised by DOMPurify. | M | T |
| SITE-AC31 | THE Getting started page SHALL say that the committed project settings prompt collaborators to install, as README.md does. | M | T |
