import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

const DOC = 'https://github.com/o/r/blob/main/plugins/p/skills/s/SKILL.md';

function toDom(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

describe('renderMarkdown sanitising', () => {
  it('strips <script> elements', () => {
    const html = renderMarkdown('Hello\n\n<script>window.pwned = true</script>\n\n**bold**');
    // Expected: no script element survives; normal markdown still renders.
    expect(html).not.toMatch(/<script/i);
    expect(toDom(html).querySelector('strong')?.textContent).toBe('bold');
  });

  it('strips event-handler attributes such as onerror', () => {
    const html = renderMarkdown('<img src="x.png" onerror="alert(1)"> <a href="#" onclick="alert(2)">x</a>');
    expect(html).not.toMatch(/onerror|onclick|alert/i);
  });

  it('drops javascript: URLs from links', () => {
    const html = renderMarkdown('[click](javascript:alert(1)) <a href="JaVaScRiPt:alert(1)">y</a>');
    expect(html).not.toMatch(/javascript:/i);
  });

  it('removes inline styles, iframes and forms', () => {
    const html = renderMarkdown('<p style="position:fixed">a</p><iframe src="https://evil.example"></iframe><form><input></form>');
    expect(html).not.toMatch(/style=|<iframe|<form|<input/i);
  });

  it('rewrites relative links and images to GitHub and opens external links safely', () => {
    const dom = toDom(renderMarkdown('[ref](references/a.md) [top](#use-case) [ext](https://example.com) ![d](img/d.png)', { documentUrl: DOC }));
    const links = [...dom.querySelectorAll('a')];
    // Expected: relative and in-page links point at the file on GitHub (never at the hash router).
    expect(links[0]?.getAttribute('href')).toBe('https://github.com/o/r/blob/main/plugins/p/skills/s/references/a.md');
    expect(links[1]?.getAttribute('href')).toBe(`${DOC}#use-case`);
    // Expected: external links open in a new tab without an opener.
    expect(links[2]?.getAttribute('target')).toBe('_blank');
    expect(links[2]?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(dom.querySelector('img')?.getAttribute('src')).toBe('https://github.com/o/r/raw/main/plugins/p/skills/s/img/d.png');
  });
});

describe('renderMarkdown mermaid blocks', () => {
  const README = 'https://github.com/o/r/blob/main/plugins/p/README.md';
  const SOURCE = 'flowchart TD\n    A["Request"] --> B["Spec<br/>approved"]';

  it('renders a mermaid block as a labelled Diagram with the source collapsed and a link to the document on GitHub', () => {
    const dom = toDom(renderMarkdown(`Intro\n\n\`\`\`mermaid\n${SOURCE}\n\`\`\`\n`, { documentUrl: README }));
    const figure = dom.querySelector('figure.diagram');
    // Expected: a figure labelled "Diagram" instead of a bare code block.
    expect(figure?.querySelector('figcaption')?.textContent).toBe('Diagram');
    // Expected: the source sits in a closed <details>, kept verbatim as text.
    const details = figure?.querySelector('details');
    expect(details?.hasAttribute('open')).toBe(false);
    expect(details?.querySelector('summary')?.textContent).toBe('Show the diagram source (Mermaid)');
    expect(details?.querySelector('code')?.textContent).toBe(SOURCE);
    // Expected: a link to the README on GitHub, which renders the diagram, opened safely in a new tab.
    const link = figure?.querySelector('a');
    expect(link?.textContent).toBe('View the rendered diagram on GitHub');
    expect(link?.getAttribute('href')).toBe(README);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('keeps markup inside a mermaid block as text and still sanitises it', () => {
    const html = renderMarkdown('```mermaid\ngraph TD\nA["<img src=x onerror=alert(1)>"] --> B["<script>alert(2)</script>"]\n```\n', { documentUrl: README });
    const dom = toDom(html);
    // Expected: no element and no handler is created from the diagram source.
    expect(dom.querySelector('img, script')).toBeNull();
    expect(html).not.toMatch(/onerror="|<script/i);
    expect(dom.querySelector('code')?.textContent).toContain('<script>alert(2)</script>');
  });

  it('omits the link without a document URL and leaves other code blocks alone', () => {
    const dom = toDom(renderMarkdown('```mermaid\ngraph TD\n```\n\n```ts\nconst a = 1;\n```\n'));
    // Expected: diagram block without a link; the TypeScript block stays a plain <pre><code>.
    expect(dom.querySelector('figure.diagram a')).toBeNull();
    expect(dom.querySelectorAll('figure')).toHaveLength(1);
    expect(dom.querySelector('pre > code.language-ts')?.textContent?.trim()).toBe('const a = 1;');
    expect(dom.querySelector('pre > code.language-ts')?.closest('figure')).toBeNull();
  });
});
