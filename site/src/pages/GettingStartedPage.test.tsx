import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp } from '../test/render';
import { fixtureData } from '../test/fixtures';

describe('Getting started page', () => {
  it('uses the entry-point plugin in every install and update command', () => {
    const data = fixtureData();
    // research-kit depends on paved-path and has no dependents; make it a live plugin.
    data.index.plugins = data.index.plugins.map((plugin) =>
      plugin.name === 'research-kit' ? { ...plugin, status: 'approved', deprecation: null } : plugin,
    );
    renderApp('#/getting-started', data);
    // Expected: the entry point, not plugins[0] (paved-path), in the session, CLI and update commands.
    for (const command of [
      '/plugin install research-kit@example-marketplace',
      'claude plugin install research-kit@example-marketplace --scope project',
      'claude plugin update research-kit@example-marketplace',
    ]) {
      expect(screen.getByText(command)).toBeInTheDocument();
    }
    expect(screen.queryByText(/paved-path@example-marketplace/)).not.toBeInTheDocument();
  });

  it('explains that the committed project settings prompt collaborators to install', () => {
    renderApp('#/getting-started');
    // Expected: wording that matches the README — commit .claude/settings.json, collaborators get a prompt.
    expect(screen.getByText(/Commit that file: collaborators who trust the repository are prompted to install/)).toBeInTheDocument();
    expect(screen.queryByText(/once per clone/)).not.toBeInTheDocument();
  });
});
