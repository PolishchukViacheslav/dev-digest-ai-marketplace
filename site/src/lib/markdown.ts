// Markdown from the repository is untrusted: it is ALWAYS sanitised with DOMPurify after marked renders it.
import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import { en } from '../i18n/en';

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

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const isMermaid = (lang: string | undefined) => (lang ?? '').trim().split(/\s+/)[0]?.toLowerCase() === 'mermaid';

/**
 * A ```mermaid block without the mermaid library (too heavy for the catalog): a labelled "Diagram" block with the
 * source collapsed and a link to the document on GitHub, which renders the diagram. Still sanitised below.
 */
function diagramBlock(source: string, context: LinkContext | undefined): string {
  const t = en.markdown;
  const link = context && /^https?:\/\//i.test(context.documentUrl)
    ? `<p class="diagram__link"><a href="${escapeHtml(context.documentUrl)}">${escapeHtml(t.diagramOnGithub)}</a></p>`
    : '';
  return [
    '<figure class="diagram">',
    `<figcaption class="diagram__label">${escapeHtml(t.diagram)}</figcaption>`,
    `<details class="diagram__source"><summary>${escapeHtml(t.diagramSource)}</summary>`,
    `<pre><code class="language-mermaid">${escapeHtml(source)}</code></pre></details>`,
    link,
    '</figure>\n',
  ].join('');
}

function parserFor(context: LinkContext | undefined): Marked {
  return new Marked({
    async: false,
    gfm: true,
    renderer: {
      code(token) {
        return isMermaid(token.lang) ? diagramBlock(token.text, context) : false;
      },
    },
  });
}

/** Renders markdown to sanitised HTML. Scripts, event handlers and javascript: URLs never survive. */
export function renderMarkdown(markdown: string, context?: LinkContext): string {
  const html = parserFor(context).parse(markdown, { async: false });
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
