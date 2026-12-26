import { describe, expect, it } from 'vitest';
import { artifactHref, hrefFor, parseHash, pluginHref, searchHref } from './routes';

describe('hash routes', () => {
  it('parses every route', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/whats-new')).toEqual({ name: 'whats-new' });
    expect(parseHash('#/getting-started')).toEqual({ name: 'getting-started' });
    expect(parseHash('#/plugin/sdd-engineering')).toEqual({ name: 'plugin', plugin: 'sdd-engineering' });
    expect(parseHash('#/artifact/skill%3Apaved%3Azod')).toEqual({ name: 'artifact', id: 'skill:paved:zod' });
    expect(parseHash('#/artifact/skill:paved:zod')).toEqual({ name: 'artifact', id: 'skill:paved:zod' });
    expect(parseHash('#/nope')).toEqual({ name: 'not-found', path: '/nope' });
    expect(parseHash('#/plugin')).toEqual({ name: 'not-found', path: '/plugin' });
  });

  it('parses search parameters and ignores unknown kinds and sorts', () => {
    expect(parseHash('#/search?q=react%20hooks&kind=skill,agent,bogus&kw=testing&author=AI%20Engineering&sort=name')).toEqual({
      name: 'search',
      params: { q: 'react hooks', kinds: ['skill', 'agent'], keywords: ['testing'], author: 'AI Engineering', sort: 'name' },
    });
    expect(parseHash('#/search?sort=random')).toEqual({
      name: 'search',
      params: { q: '', kinds: [], keywords: [], author: null, sort: 'relevance' },
    });
  });

  it('round-trips hrefs', () => {
    const href = searchHref({ q: 'a&b', kinds: ['mcp'], sort: 'updated' });
    expect(href).toBe('#/search?q=a%26b&kind=mcp&sort=updated');
    expect(hrefFor(parseHash(href))).toBe(href);
    expect(parseHash(pluginHref('x y'))).toEqual({ name: 'plugin', plugin: 'x y' });
    expect(parseHash(artifactHref('agent:p:a'))).toEqual({ name: 'artifact', id: 'agent:p:a' });
    expect(searchHref()).toBe('#/search');
  });
});
