// Hash routes (docs/SITE-SPEC.md §3). Every page and every search state is a deep link.
import { KINDS, type Kind } from './types';

export type SortKey = 'relevance' | 'name' | 'updated';
export const SORT_KEYS: readonly SortKey[] = ['relevance', 'name', 'updated'];

export interface SearchParams {
  q: string;
  kinds: Kind[];
  keywords: string[];
  author: string | null;
  sort: SortKey;
}

export type Route =
  | { name: 'home' }
  | { name: 'search'; params: SearchParams }
  | { name: 'plugin'; plugin: string }
  | { name: 'artifact'; id: string }
  | { name: 'whats-new' }
  | { name: 'getting-started' }
  | { name: 'not-found'; path: string };

export const EMPTY_SEARCH: SearchParams = { q: '', kinds: [], keywords: [], author: null, sort: 'relevance' };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const csv = (value: string | null) => (value ? value.split(',').map((item) => item.trim()).filter(Boolean) : []);

export function parseSearchParams(query: string): SearchParams {
  const params = new URLSearchParams(query);
  const sort = params.get('sort');
  return {
    q: params.get('q') ?? '',
    kinds: csv(params.get('kind')).filter((kind): kind is Kind => (KINDS as readonly string[]).includes(kind)),
    keywords: csv(params.get('kw')),
    author: params.get('author') || null,
    sort: SORT_KEYS.includes(sort as SortKey) ? (sort as SortKey) : 'relevance',
  };
}

/** Parses `location.hash` (with or without the leading '#'). */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const [pathPart = '', query = ''] = raw.split(/\?(.*)/s, 2);
  const path = pathPart.replace(/^\/?/, '/').replace(/\/+$/, '') || '/';
  const segments = path.split('/').filter(Boolean).map(safeDecode);
  if (segments.length === 0) return { name: 'home' };
  const [head, ...rest] = segments;
  if (head === 'search' && rest.length === 0) return { name: 'search', params: parseSearchParams(query) };
  if (head === 'plugin' && rest.length === 1 && rest[0]) return { name: 'plugin', plugin: rest[0] };
  if (head === 'artifact' && rest.length >= 1) return { name: 'artifact', id: rest.join('/') };
  if (head === 'whats-new' && rest.length === 0) return { name: 'whats-new' };
  if (head === 'getting-started' && rest.length === 0) return { name: 'getting-started' };
  return { name: 'not-found', path };
}

export function searchHref(params: Partial<SearchParams> = {}): string {
  const merged = { ...EMPTY_SEARCH, ...params };
  const query = new URLSearchParams();
  if (merged.q) query.set('q', merged.q);
  if (merged.kinds.length) query.set('kind', merged.kinds.join(','));
  if (merged.keywords.length) query.set('kw', merged.keywords.join(','));
  if (merged.author) query.set('author', merged.author);
  if (merged.sort !== 'relevance') query.set('sort', merged.sort);
  const text = query.toString();
  return text ? `#/search?${text}` : '#/search';
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'search':
      return searchHref(route.params);
    case 'plugin':
      return `#/plugin/${encodeURIComponent(route.plugin)}`;
    case 'artifact':
      return `#/artifact/${encodeURIComponent(route.id)}`;
    case 'whats-new':
      return '#/whats-new';
    case 'getting-started':
      return '#/getting-started';
    case 'not-found':
      return `#${route.path}`;
  }
}

export const pluginHref = (name: string) => hrefFor({ name: 'plugin', plugin: name });
export const artifactHref = (id: string) => hrefFor({ name: 'artifact', id });
export const recordHref = (record: { kind: Kind; id: string; name: string }) =>
  record.kind === 'plugin' ? pluginHref(record.name) : artifactHref(record.id);

/**
 * Navigates to a hash. Uses the History API and fires `hashchange` synchronously, so a controlled search box
 * re-renders with the new query in the same tick. `replace` keeps typing out of the browser history.
 */
export function navigate(href: string, { replace = false }: { replace?: boolean } = {}): void {
  if (window.location.hash === href) return;
  const url = new URL(window.location.href);
  url.hash = href;
  if (replace) window.history.replaceState(window.history.state, '', url);
  else window.history.pushState(null, '', url);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
