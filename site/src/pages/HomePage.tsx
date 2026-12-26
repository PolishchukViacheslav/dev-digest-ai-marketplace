import { useMemo } from 'react';
import { en } from '../i18n/en';
import { navigate, pluginHref, searchHref } from '../lib/routes';
import { formatDate } from '../lib/format';
import { KINDS } from '../lib/types';
import { useCatalog } from '../state/CatalogContext';
import { KindDot } from '../components/Badges';
import { focusGlobalSearch } from '../components/globalSearch';

const TOP_KEYWORDS = 7;
const LATEST_RELEASES = 4;

export function HomePage() {
  const { data, records } = useCatalog();
  const { index, releases } = data;
  const empty = index.plugins.length === 0;

  const counts = useMemo(() => {
    const map = Object.fromEntries(KINDS.map((kind) => [kind, 0])) as Record<(typeof KINDS)[number], number>;
    for (const record of records) map[record.kind] += 1;
    return map;
  }, [records]);

  const topKeywords = useMemo(() => {
    const tally = new Map<string, number>();
    for (const plugin of index.plugins) {
      for (const keyword of plugin.keywords) tally.set(keyword, (tally.get(keyword) ?? 0) + 1 + plugin.artifactIds.length);
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, TOP_KEYWORDS).map(([k]) => k);
  }, [index.plugins]);

  const contributingUrl = `${index.marketplace.repoUrl}/blob/main/CONTRIBUTING.md`;

  return (
    <main id="main" className="page page--home">
      <section className="hero">
        <p className="eyebrow">{en.home.eyebrow}</p>
        <h1 className="hero__title">
          {en.home.titleLine1}{' '}
          <br />
          {en.home.titleLine2}
        </h1>
        <p className="hero__subtitle">{en.home.subtitle}</p>
        <form className="hero-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <span className="hero-search__icon" aria-hidden="true">
            {en.header.searchIcon}
          </span>
          <input
            type="search"
            aria-label={en.home.searchLabel}
            placeholder={en.home.searchPlaceholder}
            autoComplete="off"
            onChange={(event) => {
              navigate(searchHref({ q: event.target.value }));
              focusGlobalSearch();
            }}
          />
        </form>
        {topKeywords.length > 0 && (
          <nav className="chips" aria-label={en.home.chipsLabel}>
            {topKeywords.map((keyword) => (
              <a key={keyword} className="chip" href={searchHref({ keywords: [keyword] })}>
                {en.home.chip(keyword)}
              </a>
            ))}
          </nav>
        )}
      </section>

      {empty ? (
        <section className="empty-state empty-state--large">
          <div className="empty-state__icon" aria-hidden="true">
            {en.home.emptyIcon}
          </div>
          <h2>{en.home.emptyTitle}</h2>
          <p className="muted">{en.home.emptyBody}</p>
          <div className="empty-state__actions">
            <a className="button button--primary button--medium" href="#/getting-started">
              {en.home.emptyGettingStarted}
            </a>
            <a className="button button--medium" href={contributingUrl} target="_blank" rel="noopener noreferrer">
              {en.home.emptyContributing}
            </a>
          </div>
        </section>
      ) : (
        <>
          <section aria-label={en.home.statsLabel} className="stats">
            {KINDS.map((kind) => (
              <a
                key={kind}
                className="stat-tile"
                data-kind={kind}
                href={searchHref({ kinds: [kind] })}
                aria-label={en.home.statTileLabel(counts[kind], en.kinds.plural[kind])}
              >
                <span className="stat-tile__count mono">{counts[kind]}</span>
                <span className="stat-tile__label">{en.kinds.plural[kind]}</span>
              </a>
            ))}
          </section>

          <section className="home-section">
            <div className="section-head">
              <h2>{en.home.whatsNew}</h2>
              <a className="muted small" href="#/whats-new">
                {en.home.allReleases}
              </a>
            </div>
            {releases.length === 0 ? (
              <p className="muted">{en.home.noReleases}</p>
            ) : (
              <ul className="release-rows">
                {releases.slice(0, LATEST_RELEASES).map((release) => (
                  <li key={release.id}>
                    <a className="release-row" href={pluginHref(release.plugin)}>
                      <span className="version-badge">{en.plugin.version(release.version)}</span>
                      <span className="release-row__text">
                        <span className="release-row__name">{release.pluginDisplayName}</span>
                        <span className="release-row__summary">{release.summary}</span>
                      </span>
                      <span className="mono faint small">{formatDate(release.date) ?? en.whatsNew.noDate}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="home-section">
            <h2>{en.home.browseByType}</h2>
            <div className="browse-kinds">
              {KINDS.map((kind) => (
                <a
                  key={kind}
                  className="browse-kind"
                  href={searchHref({ kinds: [kind] })}
                  aria-label={en.home.browseLabel(en.kinds.plural[kind], counts[kind])}
                >
                  <KindDot kind={kind} />
                  <span className="browse-kind__label">{en.kinds.plural[kind]}</span>
                  <span className="mono faint small">{counts[kind]}</span>
                </a>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
