// Small, dependency-free markdown helpers for the index generator.
// They only need to find headings, sections and list items outside fenced code.

/** Lines of `text` with a flag telling whether each line sits inside a fenced code block. */
function scan(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let fence = null;
  return lines.map((line) => {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) {
      const token = marker[1][0];
      if (fence === null) {
        fence = token;
        return { line, code: true };
      }
      if (fence === token) {
        fence = null;
        return { line, code: true };
      }
    }
    return { line, code: fence !== null };
  });
}

function headingOf(entry) {
  if (entry.code) return null;
  const match = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(entry.line);
  return match ? { level: match[1].length, text: match[2].trim() } : null;
}

/** Text of the first level-1 heading, or null. */
export function firstHeading(markdown) {
  for (const entry of scan(markdown)) {
    const heading = headingOf(entry);
    if (heading && heading.level === 1) return stripInline(heading.text);
  }
  return null;
}

/**
 * Markdown between a heading that matches `pattern` and the next heading of the same or a higher level
 * (or the next heading of any level with `{ untilAnyHeading: true }`).
 */
export function section(markdown, pattern, { untilAnyHeading = false } = {}) {
  const entries = scan(markdown);
  let start = -1;
  let level = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const heading = headingOf(entries[i]);
    if (!heading) continue;
    if (start === -1) {
      if (pattern.test(heading.text)) {
        start = i + 1;
        level = heading.level;
      }
    } else if (untilAnyHeading || heading.level <= level) {
      return entries.slice(start, i).map((e) => e.line).join('\n');
    }
  }
  return start === -1 ? null : entries.slice(start).map((e) => e.line).join('\n');
}

/** Top-level list items of a markdown fragment (nested items skipped), as plain text without wrapping quotes. */
export function listItems(markdown) {
  if (!markdown) return [];
  const items = [];
  let current = null;
  let topIndent = null;
  for (const entry of scan(markdown)) {
    if (entry.code) continue;
    const item = /^( {0,3})(?:[-*+]|\d+[.)])\s+(.*)$/.exec(entry.line);
    if (item && (topIndent === null || item[1].length <= topIndent)) {
      if (current !== null) items.push(current);
      topIndent ??= item[1].length;
      current = item[2];
    } else if (item) {
      if (current !== null) items.push(current);
      current = null;
    } else if (current !== null && /^\s{2,}\S/.test(entry.line) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(entry.line)) {
      current += ` ${entry.line.trim()}`;
    } else if (current !== null && entry.line.trim() === '') {
      items.push(current);
      current = null;
    }
  }
  if (current !== null) items.push(current);
  return items.map((text) => unquote(stripInline(text))).filter(Boolean);
}

/** First paragraph of prose (not a heading, list, table, quote or code), as plain text. */
export function firstParagraph(markdown) {
  const paragraph = [];
  for (const entry of scan(markdown)) {
    const line = entry.line.trim();
    if (entry.code || headingOf(entry) || /^([-*+]|\d+[.)])\s/.test(line) || line.startsWith('|') ||
        line.startsWith('>') || line.startsWith('<')) {
      if (paragraph.length) break;
      continue;
    }
    if (line === '') {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(line);
  }
  return paragraph.length ? stripInline(paragraph.join(' ')) : null;
}

/** Inline markdown reduced to plain text. Code spans are kept verbatim (placeholders such as
 *  `<plugin>@<marketplace>` are text, not HTML); only HTML tags outside code spans are dropped. */
export function stripInline(text) {
  const spans = [];
  const protectedText = String(text).replace(/`([^`]+)`/g, (_, code) => `\u0000${spans.push(code) - 1}\u0000`);
  return protectedText
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<\/?[a-zA-Z][\w-]*(?:\s[^<>]*)?\/?>/g, '')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])([*_])([^*_\n]+)\2(?=[^\w*]|$)/g, '$1$3')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => spans[Number(i)])
    .replace(/\s+/g, ' ')
    .trim();
}

function unquote(text) {
  const match = /^["“'‘](.*)["”'’]$/.exec(text);
  return match ? match[1].trim() : text;
}

/** Whole markdown document reduced to searchable plain text. */
export function toPlainText(markdown, limit = 20000) {
  const lines = scan(markdown).map(({ line, code }) => {
    if (code) return /^\s{0,3}(`{3,}|~{3,})/.test(line) ? '' : line;
    return line.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*>\s?/, '').replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
      .replace(/^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*$/, '');
  });
  const text = stripInline(lines.join('\n').replace(/\|/g, ' '));
  return text.length > limit ? text.slice(0, limit) : text;
}

const RELEASE_HEADING =
  /^\[?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)\]?(?:\([^)]*\))?(?:\s*[-–—:]\s*(\d{4}-\d{2}-\d{2}))?/;

/**
 * Keep-a-Changelog entries: `## [x.y.z] - YYYY-MM-DD`. `## [Unreleased]` is not a release.
 * Returns [{ version, date, notes, summary }] in file order.
 */
export function parseChangelog(markdown) {
  const entries = scan(markdown);
  const releases = [];
  let current = null;
  const close = () => {
    if (!current) return;
    const notes = current.lines.join('\n')
      .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    releases.push({ version: current.version, date: current.date, notes, summary: summarize(notes) });
    current = null;
  };
  for (const entry of entries) {
    const heading = headingOf(entry);
    if (heading && heading.level <= 2) {
      close();
      if (heading.level === 2) {
        const match = RELEASE_HEADING.exec(heading.text);
        if (match) current = { version: match[1], date: match[2] ?? null, lines: [] };
      }
      continue;
    }
    if (current) current.lines.push(entry.line);
  }
  close();
  return releases;
}

function summarize(notes) {
  const [first] = listItems(notes);
  if (first) return first;
  return firstParagraph(notes) ?? '';
}
