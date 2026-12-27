import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, satisfies } from '../lib/semver.mjs';
import { firstHeading, firstParagraph, listItems, parseChangelog, section, toPlainText } from '../lib/markdown.mjs';
import { FrontmatterError, list, splitFrontmatter } from '../lib/frontmatter.mjs';
import { buildRss, escapeXml } from '../lib/rss.mjs';

describe('semver', () => {
  const cases = [
    ['1.2.0', '^1.0.0', true],
    ['2.0.0', '^1.0.0', false],
    ['0.2.5', '^0.2.0', true],
    ['0.3.0', '^0.2.0', false],
    ['1.2.9', '~1.2.0', true],
    ['1.3.0', '~1.2.0', false],
    ['2.1.110', '>=2.1.110', true],
    ['2.1.109', '>=2.1.110', false],
    ['1.5.0', '1.x', true],
    ['1.5.0', '>=1.0.0 <1.5.0', false],
    ['3.0.0', '^1.0.0 || ^3.0.0', true],
    ['1.4.0', '1.2.3 - 1.4.0', true],
    ['2.0.0-beta.1', '^2.0.0', false],
    ['2.0.0-beta.1', '^2.0.0-0', true],
    ['1.0.0', '*', true],
    ['1.0.0', '=1.0.0', true],
  ];
  for (const [version, range, expected] of cases) {
    it(`${version} ${expected ? 'satisfies' : 'does not satisfy'} ${range}`, () => {
      assert.equal(satisfies(version, range), expected);
    });
  }

  it('returns null for ranges or versions it does not understand', () => {
    assert.equal(satisfies('not-a-version', '^1.0.0'), null);
    assert.equal(satisfies('1.0.0', 'banana'), null);
  });

  it('orders versions including pre-releases', () => {
    assert.deepEqual(['1.0.0', '1.10.0', '1.2.0', '1.2.0-rc.1'].sort(compareVersions), ['1.0.0', '1.2.0-rc.1', '1.2.0', '1.10.0']);
  });
});

describe('markdown helpers', () => {
  it('keeps placeholders inside code spans and drops only real HTML tags from summaries', () => {
    const [release] = parseChangelog('## [1.1.1] - 2026-12-27\n\n### Fixed\n\n- `claude plugin eval <plugin>@<marketplace>` alone; the reply states `<n>/<n> covered`. <br/>Done.\n');
    // Placeholders in code spans survive; the <br/> tag outside code is removed.
    assert.equal(release.summary, 'claude plugin eval <plugin>@<marketplace> alone; the reply states <n>/<n> covered. Done.');
  });
  const doc = [
    '# Title', '', 'First paragraph with `code` and [a link](x.md).', '', '## When to use', '',
    '- "Quoted request"', '- Second request', '  continues here', '', '```md', '## Not a heading', '```', '',
    '## Next', '', 'Other text.',
  ].join('\n');

  it('finds the first heading and paragraph', () => {
    assert.equal(firstHeading(doc), 'Title');
    assert.equal(firstParagraph(doc), 'First paragraph with code and a link.');
  });

  it('extracts a section and its list items, ignoring fenced code', () => {
    const when = section(doc, /^when to use/i);
    assert.ok(!when.includes('Other text'));
    assert.deepEqual(listItems(when), ['Quoted request', 'Second request continues here']);
  });

  it('keeps only top-level items and can stop at a sub-heading', () => {
    const md = '## When to use\n\n- One\n- Two\n\n### When invoked\n\n1. Step\n   - nested\n';
    // Expected: the sub-section and nested items are not trigger examples.
    assert.deepEqual(listItems(section(md, /^when to use/i, { untilAnyHeading: true })), ['One', 'Two']);
    assert.deepEqual(listItems('1. Step\n   - nested\n2. Next\n'), ['Step', 'Next']);
  });

  it('turns markdown into searchable plain text', () => {
    const text = toPlainText(doc);
    assert.ok(text.includes('Quoted request'));
    // Expected: fences and heading markers dropped, code text kept.
    assert.ok(!text.includes('```'));
    assert.ok(text.startsWith('Title First paragraph'));
    assert.ok(text.includes('## Not a heading'));
  });

  it('parses Keep a Changelog entries and skips Unreleased', () => {
    const releases = parseChangelog('# Changelog\n\n## [Unreleased]\n\n- wip\n\n## [1.1.0] - 2026-01-02\n\n### Fixed\n\n- **Bold** fix\n\n## 1.0.0\n\nInitial.\n');
    assert.deepEqual(releases.map((r) => [r.version, r.date, r.summary]), [
      ['1.1.0', '2026-01-02', 'Bold fix'],
      ['1.0.0', null, 'Initial.'],
    ]);
  });
});

describe('frontmatter', () => {
  it('splits YAML frontmatter from the body', () => {
    const { data, body, hasFrontmatter } = splitFrontmatter('---\nname: a\ntools: [Read]\n---\n# Body\n');
    assert.deepEqual(data, { name: 'a', tools: ['Read'] });
    assert.equal(body, '# Body\n');
    assert.equal(hasFrontmatter, true);
  });

  it('accepts files without frontmatter', () => {
    assert.deepEqual(splitFrontmatter('# Only body'), { data: {}, body: '# Only body', hasFrontmatter: false });
  });

  it('throws FrontmatterError on broken YAML or an unclosed block', () => {
    assert.throws(() => splitFrontmatter('---\nname: [x\n---\n'), FrontmatterError);
    assert.throws(() => splitFrontmatter('---\nname: x\n'), FrontmatterError);
    assert.throws(() => splitFrontmatter('---\n- a\n- b\n---\n'), FrontmatterError);
  });

  it('splits tool lists without breaking parenthesised arguments', () => {
    assert.deepEqual(list('Read, Grep Bash(npm run test:*)'), ['Read', 'Grep', 'Bash(npm run test:*)']);
    assert.deepEqual(list(['Read', ' Edit ']), ['Read', 'Edit']);
  });
});

describe('rss', () => {
  it('escapes XML special characters', () => {
    assert.equal(escapeXml('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
  });

  it('omits pubDate for releases without a date', () => {
    const xml = buildRss({
      title: 't', link: 'https://example.invalid/', description: 'd', lastBuildDate: '2026-12-27T00:00:00Z',
      items: [{ title: 'x', link: 'l', guid: 'g', date: null, category: 'c', description: 'y' }],
    });
    assert.ok(!xml.includes('<pubDate>'));
    assert.ok(xml.includes('<lastBuildDate>Sun, 27 Dec 2026 00:00:00 GMT</lastBuildDate>'));
  });
});
