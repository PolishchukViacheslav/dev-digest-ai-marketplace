// Remembers the last search state so "← Back" on a detail page returns to the same results.
let last: string | null = null;

export function rememberSearch(href: string): void {
  last = href;
}

export function lastSearchHref(): string {
  return last ?? '#/';
}
