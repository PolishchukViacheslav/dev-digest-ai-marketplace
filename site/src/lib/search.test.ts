import { describe, expect, it } from 'vitest';
import { fixtureData } from '../test/fixtures';
import { EMPTY_SEARCH, type SearchParams } from './routes';
import { createSearchEngine, quickSearch, runSearch } from './search';

const data = fixtureData();
const records = [...data.index.plugins, ...data.index.artifacts];
const engine = createSearchEngine(records);
const search = (params: Partial<SearchParams>) => runSearch(engine, records, { ...EMPTY_SEARCH, ...params });
const ids = (params: Partial<SearchParams>) => search(params).results.map((record) => record.id);

describe('search engine', () => {
  it('lists the whole catalog for an empty query, plugins first', () => {
    // Expected: 2 plugins + 5 components, plugins on top.
    const result = ids({});
    expect(result).toHaveLength(7);
    expect(result.slice(0, 2)).toEqual(['plugin:paved-path', 'plugin:research-kit']);
  });

  it('tolerates a typo in longer terms (fuzzy)', () => {
    // Expected: "reserch" (missing a) still finds the researcher agent.
    expect(ids({ q: 'reserch' })).toContain('agent:research-kit:researcher');
  });

  it('matches prefixes', () => {
    // Expected: "typesc" finds the TypeScript skill.
    expect(ids({ q: 'typesc' })).toContain('skill:paved-path:typescript-expert');
  });

  it('searches markdown bodies, not only names', () => {
    // Expected: "satisfies" only occurs in the skill body (searchText).
    expect(ids({ q: 'satisfies' })).toEqual(['skill:paved-path:typescript-expert']);
    // Expected: README text of a plugin is searchable.
    expect(ids({ q: 'onion' })).toEqual(['plugin:paved-path']);
  });

  it('ranks a name match above a description match', () => {
    // Expected: the agent named "researcher" outranks the plugin that only mentions it.
    const result = ids({ q: 'researcher' });
    expect(result[0]).toBe('agent:research-kit:researcher');
  });

  it('falls back to OR when no record matches every term', () => {
    // Expected: "typescript zzzzqqq" still returns TypeScript matches.
    expect(ids({ q: 'typescript zzzzqqq' })).toContain('skill:paved-path:typescript-expert');
  });

  it('returns nothing for a query that matches nothing', () => {
    expect(ids({ q: 'qqqqzzzz' })).toEqual([]);
  });

  it('filters by kind, keyword and author and counts facets over the query matches', () => {
    // Expected: kind filter keeps only skills.
    expect(ids({ kinds: ['skill'] })).toEqual(['skill:paved-path:typescript-expert', 'skill:paved-path:unit-testing']);
    // Expected: keyword filter matches any of the selected keywords.
    expect(ids({ keywords: ['research'] }).sort()).toEqual(['agent:research-kit:researcher', 'plugin:research-kit']);
    // Expected: author filter is exact.
    expect(ids({ author: 'AI Engineering' })).toHaveLength(4);
    const outcome = search({ q: 'typescript' });
    // Expected: facet counts reflect the query matches, not the whole catalog.
    expect(outcome.facets.kinds.find((facet) => facet.value === 'skill')?.count).toBe(2);
    expect(outcome.facets.kinds.find((facet) => facet.value === 'agent')?.count).toBe(0);
  });

  it('sorts by name and by recent update', () => {
    // Expected: A–Z by display name.
    expect(search({ sort: 'name', kinds: ['plugin'] }).results.map((r) => r.displayName)).toEqual(['Paved Path', 'Research Kit']);
    // Expected: newest `updated` first.
    expect(ids({ sort: 'updated' })[0]).toBe('skill:paved-path:unit-testing');
  });

  it('limits palette results', () => {
    expect(quickSearch(engine, records, '', 3)).toHaveLength(3);
    expect(quickSearch(engine, records, 'docs')[0]?.id).toBe('mcp:research-kit:docs-server');
  });
});
