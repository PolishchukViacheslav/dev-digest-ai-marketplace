import type { ReactNode } from 'react';
import { en } from '../i18n/en';
import { lastSearchHref } from '../lib/lastSearch';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="detail-section">
      <h2 className="detail-section__title">{title}</h2>
      {children}
    </section>
  );
}

/** "← Back" to the last search results, or home when the page was opened directly. */
export function BackLink() {
  return (
    <a className="back-link" href={lastSearchHref()}>
      {en.plugin.back}
    </a>
  );
}
