// Markdown from the repository is untrusted: it is ALWAYS sanitised with DOMPurify after marked renders it.
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export interface LinkContext {
  /** URL of the markdown file on GitHub (blob view); relative links resolve against it. */
  documentUrl: string;
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i;

function isRelative(url: string) {
  return !SCHEME.test(url) && !url.startsWith('//');
}

function rewriteLinks(root: DocumentFragment, context: LinkContext | undefined) {
  for (const anchor of root.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href') ?? '';
    if (context && (href.startsWith('#') || isRelative(href))) {
      // In-page anchors would collide with the hash router, relative paths with the site's base: point both at GitHub.
      anchor.setAttribute('href', new URL(href, context.documentUrl).href);
    } else if (!context && href.startsWith('#')) {
      anchor.removeAttribute('href');
    }
    const finalHref = anchor.getAttribute('href') ?? '';
    if (/^https?:/i.test(finalHref)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  }
  for (const image of root.querySelectorAll('img[src]')) {
    const src = image.getAttribute('src') ?? '';
    if (context && isRelative(src)) {
      image.setAttribute('src', new URL(src, context.documentUrl.replace('/blob/', '/raw/')).href);
    }
    image.setAttribute('loading', 'lazy');
  }
}

/** Renders markdown to sanitised HTML. Scripts, event handlers and javascript: URLs never survive. */
export function renderMarkdown(markdown: string, context?: LinkContext): string {
  const html = marked.parse(markdown, { async: false, gfm: true });
  const fragment = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style'],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!fragment) return '';
  rewriteLinks(fragment, context);
  const container = document.createElement('div');
  container.appendChild(fragment);
  return container.innerHTML;
}
