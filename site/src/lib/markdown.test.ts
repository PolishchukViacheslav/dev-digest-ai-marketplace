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
