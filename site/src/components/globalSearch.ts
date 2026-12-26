export const GLOBAL_SEARCH_ID = 'global-search';

/** Moves focus to the header search box (after the hero search navigates to the search page). */
export function focusGlobalSearch(): void {
  const input = document.getElementById(GLOBAL_SEARCH_ID);
  if (input instanceof HTMLInputElement) {
    input.focus();
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }
}
