// YAML frontmatter of skills, agents, commands and eval reports.
import YAML from 'yaml';

const FRONTMATTER = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export class FrontmatterError extends Error {}

/**
 * Splits a markdown file into its frontmatter object and body.
 * A file without frontmatter yields `{ data: {}, body: text, hasFrontmatter: false }`.
 * Throws FrontmatterError when the frontmatter is present but is not a YAML mapping.
 */
export function splitFrontmatter(text) {
  const source = text.replace(/^﻿/, '');
  const match = FRONTMATTER.exec(source);
  if (!match) {
    if (/^---[ \t]*\r?\n/.test(source)) throw new FrontmatterError('frontmatter is not closed with ---');
    return { data: {}, body: source, hasFrontmatter: false };
  }
  let data;
  try {
    data = YAML.parse(match[1], { uniqueKeys: true });
  } catch (error) {
    throw new FrontmatterError(firstLine(error.message));
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new FrontmatterError('frontmatter is not a key/value mapping');
  }
  return { data, body: source.slice(match[0].length), hasFrontmatter: true };
}

function firstLine(message) {
  return String(message).split('\n')[0];
}

/** A frontmatter value as a trimmed string, or null. */
export function str(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

/**
 * A tools-like field ("Read, Grep", "Read Grep" or ["Read", "Grep"]) as a list of names.
 * Separators inside parentheses are kept, so "Bash(npm run test:*)" stays one entry.
 */
export function list(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value !== 'string') return [];
  const items = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && (char === ',' || /\s/.test(char))) {
      if (current.trim()) items.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) items.push(current.trim());
  return items;
}
