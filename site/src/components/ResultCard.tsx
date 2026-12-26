import { en } from '../i18n/en';
import { recordHref } from '../lib/routes';
import type { CatalogRecord } from '../lib/types';
import { useCopy } from '../state/ToastContext';
import { KindBadge, StatusBadge } from './Badges';

const SHOWN_KEYWORDS = 3;

export function ResultCard({ record }: { record: CatalogRecord }) {
  const { copy, copiedKey } = useCopy();
  const copyKey = `card:${record.id}`;
  const copied = copiedKey === copyKey;
  const href = recordHref(record);
  const meta = record.kind === 'plugin'
    ? en.card.pluginMeta(record.author)
    : en.card.artifactMeta(record.pluginDisplayName, record.author);

  return (
    <article className="card result-card">
      <div className="result-card__body">
        <div className="result-card__top">
          <KindBadge kind={record.kind} />
          <span className="result-card__badges">
            {record.status === 'deprecated' && <StatusBadge status={record.status} />}
            {record.version && <span className="mono faint">{en.card.version(record.version)}</span>}
          </span>
        </div>
        <h2 className="result-card__title">
          <a href={href}>{record.displayName}</a>
        </h2>
        <p className="result-card__description">{record.description}</p>
        {record.keywords.length > 0 && (
          <ul className="keyword-list" aria-label={en.search.keywords}>
            {record.keywords.slice(0, SHOWN_KEYWORDS).map((keyword) => (
              <li key={keyword} className="mono faint">
                {en.card.keyword(keyword)}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="result-card__footer">
        <span className="result-card__meta">{meta}</span>
        <span className="result-card__actions">
          <button
            type="button"
            className="button button--small"
            data-copied={copied || undefined}
            aria-label={en.card.copyInstallLabel(record.displayName)}
            onClick={() => void copy(record.installCommand, copyKey)}
          >
            {copied ? en.card.copied : en.card.copyInstall}
          </button>
          <a className="button button--small button--primary" href={href} aria-label={en.card.openLabel(record.displayName)}>
            {en.card.open}
          </a>
        </span>
      </div>
    </article>
  );
}
