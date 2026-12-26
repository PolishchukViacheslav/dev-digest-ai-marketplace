import { en } from '../i18n/en';
import { formatDate, shortSha } from '../lib/format';
import { pluginHref } from '../lib/routes';
import { useCatalog } from '../state/CatalogContext';

export function WhatsNewPage() {
  const { data } = useCatalog();
  const feedUrl = `${import.meta.env.BASE_URL}feed.xml`;
  return (
    <main id="main" className="page page--feed">
      <a className="back-link" href="#/">
        {en.whatsNew.back}
      </a>
      <div className="feed-head">
        <h1>{en.whatsNew.title}</h1>
        <a className="rss-link mono" href={feedUrl} aria-label={en.whatsNew.rssLabel} type="application/rss+xml">
          {en.whatsNew.rss}
        </a>
      </div>
      {data.releases.length === 0 ? (
        <p className="muted">{en.whatsNew.empty}</p>
      ) : (
        <ol className="feed">
          {data.releases.map((release) => (
            <li key={release.id} className="feed-item">
              <div className="feed-item__when">
                <span className="mono feed-item__version">{en.whatsNew.version(release.version)}</span>
                <span className="mono faint small">{formatDate(release.date) ?? en.whatsNew.noDate}</span>
              </div>
              <div className="feed-item__body">
                <a className="feed-item__name" href={pluginHref(release.plugin)}>
                  {release.pluginDisplayName}
                </a>
                <p className="muted small feed-item__summary">{release.summary}</p>
                <div className="feed-item__meta">
                  {release.isCurrent && <span className="status-badge" data-status="approved">{en.whatsNew.current}</span>}
                  {release.tag && release.sha && release.url ? (
                    <a className="tag-chip mono" href={release.url} target="_blank" rel="noopener noreferrer"
                      aria-label={en.whatsNew.commitLabel(release.tag, release.sha)}>
                      {`${release.tag} ${en.common.separator} ${shortSha(release.sha)}`}
                    </a>
                  ) : (
                    <span className="tag-chip tag-chip--muted mono">{en.whatsNew.untagged}</span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
