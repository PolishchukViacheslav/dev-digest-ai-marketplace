import { useMemo } from 'react';
import { en } from '../i18n/en';
import { renderMarkdown } from '../lib/markdown';
import { useBody } from '../state/CatalogContext';

export function Markdown({ markdown, documentUrl }: { markdown: string; documentUrl?: string }) {
  const html = useMemo(
    () => renderMarkdown(markdown, documentUrl ? { documentUrl } : undefined),
    [markdown, documentUrl],
  );
  // Safe: renderMarkdown always sanitises with DOMPurify (docs/SITE-SPEC.md §10).
  return <div className="markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Fetches a generated body file and renders it as sanitised markdown. */
export function MarkdownBody({ bodyRef, documentUrl, empty }: { bodyRef: string | null; documentUrl: string; empty: string }) {
  const body = useBody(bodyRef);
  if (!body) return <p className="muted">{empty}</p>;
  if (body.status === 'loading') return <p className="muted" aria-busy="true">{en.markdown.loading}</p>;
  if (body.status === 'error') return <p className="muted">{en.markdown.error}</p>;
  return <Markdown markdown={body.text} documentUrl={documentUrl} />;
}
