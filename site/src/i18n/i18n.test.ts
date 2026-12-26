import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { en } from './en';

// Every component source (tests excluded), loaded as raw text by Vite.
const sources = import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx', '!../test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const TEXT_ATTRIBUTES = new Set(['aria-label', 'placeholder', 'title', 'alt', 'aria-description']);
const HAS_LETTER = /\p{L}/u;

function literalUiText(file: string, source: string): string[] {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && HAS_LETTER.test(node.getText())) {
      found.push(`text "${node.getText().trim()}"`);
    }
    if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(node.name.getText()) && node.initializer) {
      const init = node.initializer;
      const literal = ts.isStringLiteral(init)
        ? init
        : ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)
          ? init.expression
          : null;
      if (literal && HAS_LETTER.test(literal.text)) found.push(`${node.name.getText()}="${literal.text}"`);
    }
    if (ts.isJsxExpression(node) && node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const expression = node.expression;
      if (expression && ts.isStringLiteralLike(expression) && HAS_LETTER.test(expression.text)) {
        found.push(`string {"${expression.text}"}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found.map((entry) => `${file}: ${entry}`);
}

function leaves(value: unknown, path: string[] = []): Array<{ path: string; value: unknown }> {
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, [...path, key]));
  }
  return [{ path: path.join('.'), value }];
}

describe('i18n', () => {
  it('finds the component sources', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
  });

  it('keeps all UI text in i18n/en.ts (no literal text in components)', () => {
    const violations = Object.entries(sources).flatMap(([file, source]) => literalUiText(file, source));
    expect(violations).toEqual([]);
  });

  it('has a non-empty English value for every message', () => {
    for (const { path, value } of leaves(en)) {
      if (typeof value === 'function') {
        const args = Array.from({ length: value.length }, () => '7');
        expect(String((value as (...input: unknown[]) => unknown)(...args)).trim(), path).not.toBe('');
      } else {
        expect(typeof value, path).toBe('string');
        expect(String(value).trim(), path).not.toBe('');
      }
    }
  });

  it('contains English text only', () => {
    const text = JSON.stringify(leaves(en).map(({ value }) => (typeof value === 'function' ? value.toString() : value)));
    expect(text).not.toMatch(/\p{Script=Cyrillic}/u);
  });
});
