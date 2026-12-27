import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './test/render';
import { emptyData, fixtureData } from './test/fixtures';
import { THEME_STORAGE_KEY } from './lib/theme';

describe('routing and deep links', () => {
  it('renders the home page at #/', () => {
    renderApp('#/');
    // Expected: hero heading, six stat tiles linking to filtered search, latest release.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Find the right artifact');
    const stats = screen.getByRole('region', { name: 'Catalog contents' });
    expect(within(stats).getAllByRole('link')).toHaveLength(6);
    expect(within(stats).getByRole('link', { name: '2 skills — browse' })).toHaveAttribute('href', '#/search?kind=skill');
    expect(screen.getByText('Docs MCP server added')).toBeInTheDocument();
  });

  it('renders a filtered search from a deep link', () => {
    renderApp('#/search?q=typescript&kind=skill');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for “typescript”');
    expect(screen.getByText('2 results')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'skills (2)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates the URL when a filter or sort changes', async () => {
    const user = userEvent.setup();
    renderApp('#/search');
    await user.click(screen.getByRole('button', { name: 'agents (1)' }));
    // Expected: the filter is part of the hash (shareable).
    expect(window.location.hash).toBe('#/search?kind=agent');
    expect(screen.getByText('1 result')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'name');
    expect(window.location.hash).toBe('#/search?kind=agent&sort=name');
  });

  it('typing in the header search navigates to the search page', async () => {
    const user = userEvent.setup();
    renderApp('#/getting-started');
    await user.type(screen.getByRole('searchbox', { name: 'Search the catalog' }), 'docs');
    expect(window.location.hash).toBe('#/search?q=docs');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for “docs”');
  });

  it('shows "Nothing found" with a reset button', async () => {
    const user = userEvent.setup();
    renderApp('#/search?q=qqqqzzzz');
    expect(screen.getByRole('heading', { name: 'Nothing found' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(window.location.hash).toBe('#/search');
    expect(screen.getByText('7 results')).toBeInTheDocument();
  });

  it('renders the plugin page with facts, dependencies, dependents and both install commands', async () => {
    renderApp('#/plugin/research-kit');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Research Kit');
    // Expected: both install forms.
    expect(screen.getByText('/plugin install research-kit@example-marketplace')).toBeInTheDocument();
    expect(screen.getByText('claude plugin install research-kit@example-marketplace --scope project')).toBeInTheDocument();
    // Expected: deprecation notice with the replacement.
    expect(screen.getByRole('note')).toHaveTextContent('This plugin is deprecated');
    expect(within(screen.getByRole('note')).getByRole('link', { name: 'paved-path' })).toHaveAttribute('href', '#/plugin/paved-path');
    // Expected: dependency graph links the dependency with its range and resolved version.
    const graph = screen.getByRole('group', { name: 'Dependency graph' });
    expect(within(graph).getByRole('link', { name: 'paved-path' })).toBeInTheDocument();
    expect(within(graph).getByText('^1.0.0')).toBeInTheDocument();
    expect(within(graph).getByText('→ v1.2.0')).toBeInTheDocument();
    // Expected: permissions and secret slots.
    expect(screen.getByText('DOCS_TOKEN: read-only token')).toBeInTheDocument();
    // Expected: composition grouped by kind.
    expect(screen.getByRole('link', { name: /researcher/ })).toHaveAttribute('href', '#/artifact/agent%3Aresearch-kit%3Aresearcher');
    expect(screen.getByText('Hook that runs on the PostToolUse event.')).toBeInTheDocument();
    // Expected: untagged release.
    expect(screen.getByText('untagged')).toBeInTheDocument();
  });

  it('shows dependents, last eval, source commit and the rendered README on the dependency side', async () => {
    renderApp('#/plugin/paved-path');
    const graph = screen.getByRole('group', { name: 'Dependency graph' });
    expect(within(graph).getByRole('link', { name: 'research-kit' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '5/5 passed' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '0123456' })).toHaveAttribute(
      'href',
      'https://github.com/example-org/example-marketplace/commit/0123456789abcdef0123456789abcdef01234567',
    );
    // Expected: README fetched lazily and rendered; relative links point at GitHub.
    const link = await screen.findByRole('link', { name: 'the guide' });
    expect(link).toHaveAttribute('href', 'https://github.com/example-org/example-marketplace/blob/main/plugins/paved-path/docs/guide.md');
  });

  it('renders an artifact page per kind', async () => {
    const { unmount } = renderApp('#/artifact/skill%3Apaved-path%3Atypescript-expert');
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Catalog / Paved Path / typescript-expert');
    expect(screen.getByText('Fix this generic constraint')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'scripts/check.py' })).toBeInTheDocument();
    expect(screen.getByText('/plugin install paved-path@example-marketplace')).toBeInTheDocument();
    expect(await screen.findByText('satisfies')).toBeInTheDocument();
    unmount();

    renderApp('#/artifact/agent%3Aresearch-kit%3Aresearcher');
    expect(screen.getByText('read-only')).toBeInTheDocument();
    expect(screen.getByText('Read, Grep, Glob, WebSearch')).toBeInTheDocument();
  });

  it('renders hook and MCP details', () => {
    const { unmount } = renderApp('#/artifact/hook%3Aresearch-kit%3APostToolUse');
    expect(screen.getByText('npm run fmt')).toBeInTheDocument();
    expect(screen.getByText('Edit|Write')).toBeInTheDocument();
    unmount();
    renderApp('#/artifact/mcp%3Aresearch-kit%3Adocs-server');
    expect(screen.getByText('env: DOCS_TOKEN')).toBeInTheDocument();
    expect(screen.getByText('node server.js')).toBeInTheDocument();
  });

  it("renders What's new with the RSS link and Getting started with copyable commands", () => {
    const { unmount } = renderApp('#/whats-new');
    expect(screen.getByRole('link', { name: 'Subscribe to releases with RSS' })).toHaveAttribute('href', '/feed.xml');
    const items = screen.getAllByRole('listitem').filter((item) => item.classList.contains('feed-item'));
    expect(items.map((item) => within(item).getByRole('link', { name: /Research Kit|Paved Path/ }).textContent)).toEqual([
      'Research Kit',
      'Paved Path',
    ]);
    unmount();
    renderApp('#/getting-started');
    for (const command of [
      '/plugin marketplace add example-org/example-marketplace',
      '/plugin install paved-path@example-marketplace',
      '/reload-plugins',
      'claude plugin list --json',
      '/plugin marketplace update example-marketplace',
      'claude plugin update paved-path@example-marketplace',
    ]) {
      expect(screen.getByText(command)).toBeInTheDocument();
    }
    expect(screen.getByText(/"autoUpdate": true/)).toBeInTheDocument();
  });

  it('renders not-found pages for unknown routes, plugins and artifacts', () => {
    const first = renderApp('#/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    first.unmount();
    const second = renderApp('#/plugin/ghost');
    expect(screen.getByRole('heading', { name: 'Plugin not found' })).toBeInTheDocument();
    second.unmount();
    renderApp('#/artifact/skill%3Aghost%3Ax');
    expect(screen.getByRole('heading', { name: 'Component not found' })).toBeInTheDocument();
  });

  it('follows the hash when the user clicks a result link', async () => {
    const user = userEvent.setup();
    renderApp('#/search?q=researcher');
    await user.click(screen.getAllByRole('link', { name: 'researcher' })[0]!);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('researcher'));
  });
});

describe('copy install', () => {
  it('copies the install command from a result card and shows the toast', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderApp('#/search?kind=plugin');
    await user.click(screen.getByRole('button', { name: 'Copy the install command for Paved Path' }));
    // Expected: exact command on the clipboard, toast, "Copied ✓" on the button.
    expect(writeText).toHaveBeenCalledWith('/plugin install paved-path@example-marketplace');
    expect(await screen.findByRole('status')).toHaveTextContent('Copied to clipboard');
    expect(screen.getByRole('button', { name: 'Copy the install command for Paved Path' })).toHaveTextContent('Copied ✓');
  });

  it('copies the CLI form on the plugin page', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderApp('#/plugin/paved-path');
    await user.click(screen.getByRole('button', { name: 'Copy: claude plugin install paved-path@example-marketplace --scope project' }));
    expect(writeText).toHaveBeenCalledWith('claude plugin install paved-path@example-marketplace --scope project');
    expect(await screen.findByText('Copied to clipboard')).toBeInTheDocument();
  });

  it('reports a failed copy instead of pretending it worked', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderApp('#/getting-started');
    await user.click(screen.getByRole('button', { name: 'Copy: /reload-plugins' }));
    expect(await screen.findByText('Copy failed — select the command and copy it manually')).toBeInTheDocument();
  });
});

describe('command palette', () => {
  it('opens with Ctrl+K, searches, opens a result with Enter and closes with Escape', async () => {
    const user = userEvent.setup();
    renderApp('#/');
    await user.keyboard('{Control>}k{/Control}');
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    const input = within(dialog).getByRole('combobox');
    expect(input).toHaveFocus();
    await user.type(input, 'researcher');
    expect(within(dialog).getAllByRole('option')[0]).toHaveTextContent('researcher');
    await user.keyboard('{Enter}');
    // Expected: navigated to the agent and the palette closed.
    expect(window.location.hash).toBe('#/artifact/agent%3Aresearch-kit%3Aresearcher');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.keyboard('{Meta>}k{/Meta}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says "Nothing found" for a query without matches', async () => {
    const user = userEvent.setup();
    renderApp('#/');
    await user.click(screen.getByRole('button', { name: 'Open the command palette' }));
    await user.type(screen.getByRole('combobox'), 'qqqqzzzz');
    expect(screen.getByText('Nothing found')).toBeInTheDocument();
  });
});

describe('empty states', () => {
  it('shows the empty-catalog state with Getting started and CONTRIBUTING links', () => {
    renderApp('#/', emptyData());
    const heading = screen.getByRole('heading', { name: 'The catalog is empty' });
    const state = within(heading.closest('section')!);
    expect(state.getByRole('link', { name: 'Getting started' })).toHaveAttribute('href', '#/getting-started');
    expect(state.getByRole('link', { name: 'CONTRIBUTING.md' })).toHaveAttribute(
      'href',
      'https://github.com/example-org/example-marketplace/blob/main/CONTRIBUTING.md',
    );
    expect(screen.queryByRole('region', { name: 'Catalog contents' })).not.toBeInTheDocument();
  });

  it('shows empty search, empty release feed and a placeholder plugin in Getting started', () => {
    const first = renderApp('#/search', emptyData());
    expect(screen.getByRole('heading', { name: 'Nothing found' })).toBeInTheDocument();
    first.unmount();
    const second = renderApp('#/whats-new', emptyData());
    expect(screen.getByText('No releases yet.')).toBeInTheDocument();
    second.unmount();
    renderApp('#/getting-started', emptyData());
    expect(screen.getByText('/plugin install <plugin>@example-marketplace')).toBeInTheDocument();
  });
});

describe('theme', () => {
  it('defaults to dark and persists the light theme', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('#/');
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to the light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    unmount();
    // Expected: a new visit starts in the stored theme.
    renderApp('#/');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Switch to the dark theme' })).toBeInTheDocument();
  });
});

describe('markdown bodies from the repository', () => {
  it('never injects a script or event handler from a body file', async () => {
    const data = fixtureData();
    const evil = '# Evil\n\n<script>window.__pwned = true</script>\n\n<img src="x" onerror="window.__pwned = true">\n';
    renderApp('#/plugin/paved-path', data, async () => evil);
    expect(await screen.findByRole('heading', { name: 'Evil' })).toBeInTheDocument();
    await act(async () => {});
    // Expected: no script element and no handler attribute anywhere in the document.
    expect(document.querySelector('.markdown script')).toBeNull();
    expect(document.querySelector('.markdown [onerror]')).toBeNull();
    expect((window as unknown as { __pwned?: boolean }).__pwned).toBeUndefined();
  });

  it('shows an error when a body cannot be loaded', async () => {
    renderApp('#/plugin/paved-path', fixtureData(), async () => {
      throw new Error('404');
    });
    expect(await screen.findByText('The document could not be loaded.')).toBeInTheDocument();
  });

  it('shows a README mermaid block as a Diagram that links to the README on GitHub', async () => {
    const readme = '# Paved Path\n\n```mermaid\nflowchart TD\n  A --> B\n```\n';
    renderApp('#/plugin/paved-path', fixtureData(), async () => readme);
    const link = await screen.findByRole('link', { name: 'View the rendered diagram on GitHub' });
    // Expected: the plugin README on GitHub, from the index repository URL; the source is collapsed, not shown raw.
    expect(link).toHaveAttribute('href', 'https://github.com/example-org/example-marketplace/blob/main/plugins/paved-path/README.md');
    expect(screen.getAllByText('Diagram')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Show the diagram source (Mermaid)')[0]!.closest('details')).not.toHaveAttribute('open');
  });

  it('renders release notes inside the changelog', () => {
    renderApp('#/plugin/paved-path');
    fireEvent.click(screen.getByText('Release notes'));
    expect(screen.getAllByText('Strict generics guidance').length).toBeGreaterThan(0);
  });
});
