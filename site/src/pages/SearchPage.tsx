import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { rememberSearch } from '../lib/lastSearch';
import { en } from '../i18n/en';
import { EMPTY_SEARCH, navigate, searchHref, SORT_KEYS, type SearchParams, type SortKey } from '../lib/routes';
import { runSearch, type FacetValue } from '../lib/search';
import type { Kind } from '../lib/types';
import { useCatalog } from '../state/CatalogContext';
import { KindDot } from '../components/Badges';
import { ResultCard } from '../components/ResultCard';

const KEYWORDS_COLLAPSED = 16;
const SORT_LABELS: Record<SortKey, string> = {
  relevance: en.search.sortRelevance,
  name: en.search.sortName,
  updated: en.search.sortUpdated,
};

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

export function SearchPage({ params }: { params: SearchParams }) {
  const { engine, records } = useCatalog();
  const outcome = useMemo(() => runSearch(engine, records, params), [engine, records, params]);
  const [allKeywords, setAllKeywords] = useState(false);
  const href = searchHref(params);
  useEffect(() => rememberSearch(href), [href]);

  const update = (next: Partial<SearchParams>) => navigate(searchHref({ ...params, ...next }), { replace: true });
  const reset = () => navigate(searchHref({ ...EMPTY_SEARCH, sort: params.sort }), { replace: true });

  const keywords = allKeywords ? outcome.facets.keywords : outcome.facets.keywords.slice(0, KEYWORDS_COLLAPSED);
  const hiddenKeywords = outcome.facets.keywords.length - KEYWORDS_COLLAPSED;

  return (
    <main id="main" className="page page--search">
      <aside className="filters" aria-label={en.search.filtersRegion}>
        <div className="filters__head">
          <span className="overline">{en.search.filters}</span>
          <button type="button" className="link-button" onClick={reset}>
            {en.search.reset}
          </button>
        </div>

        <FacetGroup title={en.search.type}>
          <ul className="facet-list">
            {outcome.facets.kinds.map((facet: FacetValue<Kind>) => (
              <li key={facet.value}>
                <button
                  type="button"
                  className="facet"
                  aria-pressed={facet.active}
                  aria-label={en.search.facetCount(en.kinds.plural[facet.value], facet.count)}
                  onClick={() => update({ kinds: toggle(params.kinds, facet.value) })}
                >
                  <KindDot kind={facet.value} />
                  <span className="facet__label">{en.kinds.plural[facet.value]}</span>
                  <span className="mono faint small">{facet.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </FacetGroup>

        {outcome.facets.keywords.length > 0 && (
          <FacetGroup title={en.search.keywords}>
            <div className="keyword-facets">
              {keywords.map((facet) => (
                <button
                  key={facet.value}
                  type="button"
                  className="keyword-facet"
                  aria-pressed={facet.active}
                  aria-label={en.search.facetCount(facet.value, facet.count)}
                  onClick={() => update({ keywords: toggle(params.keywords, facet.value) })}
                >
                  {facet.value}
                </button>
              ))}
            </div>
            {hiddenKeywords > 0 && (
              <button type="button" className="link-button small" onClick={() => setAllKeywords((value) => !value)}>
                {allKeywords ? en.search.showLess : en.search.showMore(hiddenKeywords)}
              </button>
            )}
          </FacetGroup>
        )}

        {outcome.facets.authors.length > 0 && (
          <FacetGroup title={en.search.author}>
            <ul className="facet-list">
              {outcome.facets.authors.map((facet) => (
                <li key={facet.value}>
                  <button
                    type="button"
                    className="facet"
                    aria-pressed={facet.active}
                    aria-label={en.search.facetCount(facet.value, facet.count)}
                    onClick={() => update({ author: facet.active ? null : facet.value })}
                  >
                    <span className="facet__label">{facet.value}</span>
                    <span className="mono faint small">{facet.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </FacetGroup>
        )}
      </aside>

      <section className="results" aria-label={en.search.resultsRegion}>
        <div className="results__head">
          <div>
            <h1 className="results__title">{params.q ? en.search.headingQuery(params.q) : en.search.headingBrowse}</h1>
            <p className="muted small" aria-live="polite">
              {en.search.resultCount(outcome.results.length)}
            </p>
          </div>
          <label className="sort">
            {en.search.sortLabel}
            <select value={params.sort} onChange={(event) => update({ sort: event.target.value as SortKey })}>
              {SORT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {outcome.results.length > 0 ? (
          <div className="result-grid">
            {outcome.results.map((record) => (
              <ResultCard key={record.id} record={record} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state__icon" aria-hidden="true">
              {en.search.nothingIcon}
            </div>
            <h2>{en.search.nothingTitle}</h2>
            <p className="muted">{en.search.nothingBody}</p>
            <button type="button" className="button button--medium" onClick={reset}>
              {en.search.resetFilters}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

function FacetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="facet-group" role="group" aria-label={title}>
      <h2 className="facet-group__title">{title}</h2>
      {children}
    </div>
  );
}
