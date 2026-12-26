import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createSearchEngine, type SearchEngine } from '../lib/search';
import type {
  ArtifactRecord,
  CatalogData,
  CatalogIndex,
  CatalogRecord,
  PluginRecord,
  ReleasesFile,
} from '../lib/types';

export type BodyFetcher = (bodyRef: string) => Promise<string>;

export interface Catalog {
  data: CatalogData;
  records: CatalogRecord[];
  plugins: Map<string, PluginRecord>;
  artifacts: Map<string, ArtifactRecord>;
  engine: SearchEngine;
  loadBody: BodyFetcher;
}

const CatalogContext = createContext<Catalog | null>(null);

const assetUrl = (file: string) => `${import.meta.env.BASE_URL}${file}`;

async function fetchJson<T>(file: string): Promise<T> {
  const response = await fetch(assetUrl(file), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** Loads the generated index files that ship next to index.html. */
export async function loadCatalogData(): Promise<CatalogData> {
  const [index, releases] = await Promise.all([
    fetchJson<CatalogIndex>('index.json'),
    fetchJson<ReleasesFile>('releases.json'),
  ]);
  return { index, releases: releases.releases };
}

export const fetchBodyFromSite: BodyFetcher = async (bodyRef) => {
  const response = await fetch(assetUrl(bodyRef));
  if (!response.ok) throw new Error(`${bodyRef}: HTTP ${response.status}`);
  return response.text();
};

export function buildCatalog(data: CatalogData, fetchBody: BodyFetcher): Catalog {
  const records: CatalogRecord[] = [...data.index.plugins, ...data.index.artifacts];
  const cache = new Map<string, Promise<string>>();
  return {
    data,
    records,
    plugins: new Map(data.index.plugins.map((plugin) => [plugin.name, plugin])),
    artifacts: new Map(data.index.artifacts.map((artifact) => [artifact.id, artifact])),
    engine: createSearchEngine(records),
    loadBody: (bodyRef) => {
      let pending = cache.get(bodyRef);
      if (!pending) {
        pending = fetchBody(bodyRef);
        pending.catch(() => cache.delete(bodyRef));
        cache.set(bodyRef, pending);
      }
      return pending;
    },
  };
}

export function CatalogProvider({ catalog, children }: { catalog: Catalog; children: ReactNode }) {
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): Catalog {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('useCatalog must be used inside <CatalogProvider>');
  return catalog;
}

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; catalog: Catalog };

/** Fetches the index once (or uses `initialData`) and exposes a retry. */
export function useCatalogLoader(initialData?: CatalogData, fetchBody: BodyFetcher = fetchBodyFromSite) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState>(() =>
    initialData ? { status: 'ready', catalog: buildCatalog(initialData, fetchBody) } : { status: 'loading' },
  );

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    setState({ status: 'loading' });
    loadCatalogData()
      .then((data) => !cancelled && setState({ status: 'ready', catalog: buildCatalog(data, fetchBody) }))
      .catch(() => !cancelled && setState({ status: 'error' }));
    return () => {
      cancelled = true;
    };
  }, [initialData, fetchBody, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return useMemo(() => ({ state, retry }), [state, retry]);
}

type BodyState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; text: string };

/** Lazily loads a markdown body by its `bodyRef`. */
export function useBody(bodyRef: string | null): BodyState | null {
  const { loadBody } = useCatalog();
  const [state, setState] = useState<{ ref: string; value: BodyState } | null>(null);

  useEffect(() => {
    if (!bodyRef) return;
    let cancelled = false;
    setState({ ref: bodyRef, value: { status: 'loading' } });
    loadBody(bodyRef)
      .then((text) => !cancelled && setState({ ref: bodyRef, value: { status: 'ready', text } }))
      .catch(() => !cancelled && setState({ ref: bodyRef, value: { status: 'error' } }));
    return () => {
      cancelled = true;
    };
  }, [bodyRef, loadBody]);

  if (!bodyRef) return null;
  return state?.ref === bodyRef ? state.value : { status: 'loading' };
}
