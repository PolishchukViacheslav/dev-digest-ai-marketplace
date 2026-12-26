// RSS 2.0 feed of releases.

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // Characters that XML 1.0 forbids.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

/** RFC 822 date for RSS, or null when the input is not a date. */
export function rfc822(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toUTCString();
}

/**
 * @param {{ title: string, link: string, description: string, lastBuildDate: string,
 *           items: Array<{ title: string, link: string, guid: string, date: string|null, category: string,
 *                          description: string }> }} feed
 */
export function buildRss(feed) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(feed.title)}</title>`,
    `    <link>${escapeXml(feed.link)}</link>`,
    `    <description>${escapeXml(feed.description)}</description>`,
    '    <language>en</language>',
    `    <atom:link href="${escapeXml(new URL('feed.xml', feed.link).href)}" rel="self" type="application/rss+xml"/>`,
  ];
  const built = rfc822(feed.lastBuildDate);
  if (built) lines.push(`    <lastBuildDate>${built}</lastBuildDate>`);
  for (const item of feed.items) {
    lines.push('    <item>');
    lines.push(`      <title>${escapeXml(item.title)}</title>`);
    lines.push(`      <link>${escapeXml(item.link)}</link>`);
    lines.push(`      <guid isPermaLink="false">${escapeXml(item.guid)}</guid>`);
    const published = rfc822(item.date);
    if (published) lines.push(`      <pubDate>${published}</pubDate>`);
    lines.push(`      <category>${escapeXml(item.category)}</category>`);
    lines.push(`      <description>${escapeXml(item.description)}</description>`);
    lines.push('    </item>');
  }
  lines.push('  </channel>', '</rss>', '');
  return lines.join('\n');
}
