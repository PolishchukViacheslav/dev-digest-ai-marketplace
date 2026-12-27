import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/render';
import { fixtureData } from '../test/fixtures';
import type { ArtifactRecord, CatalogData } from '../lib/types';

const HOOK = '#/artifact/hook%3Aresearch-kit%3APostToolUse';
const MCP = '#/artifact/mcp%3Aresearch-kit%3Adocs-server';

/** The <dd> next to the first <dt> with this label inside `container`. */
function fact(label: string, container: HTMLElement = document.body): HTMLElement {
  const term = within(container).getAllByText(label, { selector: 'dt' })[0]!;
  return term.nextElementSibling as HTMLElement;
}

function withArtifact(id: string, change: (artifact: ArtifactRecord) => ArtifactRecord): CatalogData {
  const data = fixtureData();
  data.index.artifacts = data.index.artifacts.map((artifact) => (artifact.id === id ? change(artifact) : artifact));
  return data;
}

describe('hook page', () => {
  it('shows the event and, per handler, the matcher, the command and the declared side effects', () => {
    renderApp(HOOK);
    // Expected: event from the config.
    expect(fact('Event')).toHaveTextContent('PostToolUse');
    const handler = screen.getByRole('listitem');
    // Expected: matcher, command with type and timeout, and the side effects from metadata.permissions.hooks.
    expect(fact('Matcher', handler)).toHaveTextContent('Edit|Write');
    expect(fact('Command', handler)).toHaveTextContent('Type: command · timeout 30s');
    expect(within(fact('Command', handler)).getByText('npm run fmt')).toBeInTheDocument();
    expect(fact('Side effects', handler)).toHaveTextContent('rewrites the edited files with the formatter');
  });

  it('says when the side effects are not declared and when a handler has no matcher', () => {
    const data = withArtifact('hook:research-kit:PostToolUse', (artifact) => ({
      ...artifact,
      hook: {
        ...artifact.hook!,
        handlers: [{ matcher: null, type: 'command', command: 'echo done', timeout: null, sideEffects: null }],
      },
    }));
    renderApp(HOOK, data);
    const handler = screen.getByRole('listitem');
    // Expected: a visible "not declared" warning instead of an empty value, and the no-matcher wording.
    expect(fact('Side effects', handler)).toHaveTextContent('not declared in plugin.json (metadata.permissions)');
    expect(fact('Matcher', handler)).toHaveTextContent('none (runs on every event)');
    expect(fact('Command', handler)).not.toHaveTextContent('timeout');
  });
});

describe('MCP server page', () => {
  it('shows transport, command, declared auth and data accessed, runtime tools and the config credentials', () => {
    renderApp(MCP);
    // Expected: config facts.
    expect(fact('Transport')).toHaveTextContent('stdio');
    expect(fact('Command')).toHaveTextContent('node server.js');
    // Expected: declared facts from metadata.permissions.mcp.
    expect(fact('Auth')).toHaveTextContent('DOCS_TOKEN environment variable (read-only token)');
    expect(fact('Data accessed')).toHaveTextContent('reads pages of the docs site; writes nothing');
    // Expected: no declared tools → discovered at runtime.
    expect(fact('Tools')).toHaveTextContent('discovered at runtime');
    // Expected: the env var name the config references, never a value.
    expect(fact('Credentials in the config')).toHaveTextContent('env: DOCS_TOKEN');
  });

  it('shows the URL of an HTTP server, its declared tools and warns about missing declarations', () => {
    const data = withArtifact('mcp:research-kit:docs-server', (artifact) => ({
      ...artifact,
      mcp: {
        ...artifact.mcp!,
        transport: 'http',
        command: null,
        args: [],
        url: 'https://mcp.example.invalid/docs',
        envKeys: [],
        credentials: 'none',
        auth: null,
        dataAccessed: null,
        tools: ['search_docs', 'get_page'],
      },
    }));
    renderApp(MCP, data);
    // Expected: URL instead of a command.
    expect(fact('URL')).toHaveTextContent('https://mcp.example.invalid/docs');
    expect(screen.queryByText('Command', { selector: 'dt' })).not.toBeInTheDocument();
    // Expected: declared tools listed in the details and as chips.
    expect(fact('Tools')).toHaveTextContent('search_docs, get_page');
    expect(screen.getByText('search_docs', { selector: '.tool-chip' })).toBeInTheDocument();
    // Expected: missing auth and data accessed are flagged, not left blank.
    expect(fact('Auth')).toHaveTextContent('not declared in plugin.json (metadata.permissions)');
    expect(fact('Data accessed')).toHaveTextContent('not declared in plugin.json (metadata.permissions)');
  });
});
