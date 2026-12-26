// Client-side search (docs/SITE-SPEC.md §6): MiniSearch over names, descriptions, keywords and markdown bodies.
import MiniSearch from 'minisearch';
import { KINDS, type CatalogRecord, type Kind } from './types';
import type { SearchParams, SortKey } from './routes';

interface SearchDoc {
  id: string;
  name: string;
  displayName: string;
  keywords: string;
  description: string;
  searchText: string;
}

export const SEARCH_BOOST = { name: 4, displayName: 3, keywords: 2, description: 1.5, searchText: 1 } as const;

/** Edit distance of 20 % of the term (one typo for 4–7 characters); no fuzziness for short terms. */
const fuzzy = (term: string) => (term.length >= 4 ? 0.2 : false);

export interface SearchEngine {
  /** Scores by record id; `null` for an empty query (everything matches). */
  scores(query: string): Map<string, number> | null;
}

export function createSearchEngine(records: CatalogRecord[]): SearchEngine {
  const mini = new MiniSearch<SearchDoc>({
    idField: 'id',
    fields: ['name', 'displayName', 'keywords', 'description', 'searchText'],
    searchOptions: { boost: { ...SEARCH_BOOST }, prefix: true, fuzzy },
  });
  mini.addAll(
    records.map((record) => ({
      id: record.id,
      name: record.name,
      displayName: record.displayName,
      keywords: [...record.keywords, ...(record.kind === 'plugin' ? record.tags : [])].join(' '),
      description: record.description,
      searchText: record.searchText,
    })),
  );
  return {
    scores(query) {
      const text = query.trim();
      if (!text) return null;
      let hits = mini.search(text, { combineWith: 'AND' });
      if (hits.length === 0) hits = mini.search(text, { combineWith: 'OR' });
      return new Map(hits.map((hit) => [String(hit.id), hit.score]));
    },
  };
}

export interface FacetValue<T extends string = string> {
  value: T;
  count: number;
  active: boolean;
}

export interface SearchOutcome {
  results: CatalogRecord[];
  /** Records that match the query before filters (facet counts are computed over these). */
  matched: number;
  facets: { kinds: FacetValue<Kind>[]; keywords: FacetValue[]; authors: FacetValue[] };
}

function countBy(records: CatalogRecord[], pick: (record: CatalogRecord) => string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const record of records) {
    for (const value of new Set(pick(record))) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

function facetList(counts: Map<string, number>, active: string[]): FacetValue[] {
  const values = new Set([...counts.keys(), ...active]);
  return [...values]
    .map((value) => ({ value, count: counts.get(value) ?? 0, active: active.includes(value) }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

const byName = (a: CatalogRecord, b: CatalogRecord) =>
  a.displayName.localeCompare(b.displayName, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id);

export function sortRecords(records: CatalogRecord[], sort: SortKey, scores: Map<string, number> | null): CatalogRecord[] {
  const list = [...records];
  if (sort === 'name') return list.sort(byName);
  if (sort === 'updated') {
    return list.sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '') || byName(a, b));
  }
  if (!scores) {
    // No query: plugins first, then components grouped by kind.
    return list.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byName(a, b));
  }
  return list.sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || byName(a, b));
}

/** Query → matches → facet counts → filters → sort. */
export function runSearch(engine: SearchEngine, records: CatalogRecord[], params: SearchParams): SearchOutcome {
  const scores = engine.scores(params.q);
  const matched = scores ? records.filter((record) => scores.has(record.id)) : records;

  const kindCounts = countBy(matched, (record) => [record.kind]);
  const facets = {
    kinds: KINDS.map((kind) => ({ value: kind, count: kindCounts.get(kind) ?? 0, active: params.kinds.includes(kind) })),
    keywords: facetList(countBy(matched, (record) => record.keywords), params.keywords),
    authors: facetList(countBy(matched, (record) => (record.author ? [record.author] : [])), params.author ? [params.author] : []),
  };

  const filtered = matched.filter(
    (record) =>
      (params.kinds.length === 0 || params.kinds.includes(record.kind)) &&
      (params.keywords.length === 0 || params.keywords.some((keyword) => record.keywords.includes(keyword))) &&
      (!params.author || record.author === params.author),
  );

  return { results: sortRecords(filtered, params.sort, scores), matched: matched.length, facets };
}

/** Top results for the command palette. */
export function quickSearch(engine: SearchEngine, records: CatalogRecord[], query: string, limit = 8): CatalogRecord[] {
  const scores = engine.scores(query);
  const pool = scores ? records.filter((record) => scores.has(record.id)) : records;
  return sortRecords(pool, 'relevance', scores).slice(0, limit);
}
