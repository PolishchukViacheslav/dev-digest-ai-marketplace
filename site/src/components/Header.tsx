import { en } from '../i18n/en';
import { EMPTY_SEARCH, navigate, searchHref, type Route } from '../lib/routes';
import type { Theme } from '../lib/theme';
import { useCatalog } from '../state/CatalogContext';
import { GLOBAL_SEARCH_ID } from './globalSearch';

interface HeaderProps {
  route: Route;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
}

export function Header({ route, theme, onToggleTheme, onOpenPalette }: HeaderProps) {
  const { data } = useCatalog();
  const onSearch = route.name === 'search';
  const params = onSearch ? route.params : EMPTY_SEARCH;

  return (
    <header className="site-header">
      <a className="brand" href="#/" aria-label={en.header.homeLabel}>
        <span className="brand__mark" aria-hidden="true">
          {en.header.logoMark}
        </span>
        <span className="brand__name">{en.header.brand}</span>
        <span className="brand__tag">{data.index.marketplace.name}</span>
      </a>
      <form className="header-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <span className="header-search__icon" aria-hidden="true">
          {en.header.searchIcon}
        </span>
        <input
          id={GLOBAL_SEARCH_ID}
          type="search"
          value={params.q}
          placeholder={en.header.searchPlaceholder}
          aria-label={en.header.searchLabel}
          autoComplete="off"
          onChange={(event) => navigate(searchHref({ ...params, q: event.target.value }), { replace: onSearch })}
        />
      </form>
      <button type="button" className="icon-button mono" aria-label={en.header.paletteButtonLabel} onClick={onOpenPalette}>
        {en.header.paletteButton}
      </button>
      <button
        type="button"
        className="icon-button icon-button--square"
        aria-label={theme === 'dark' ? en.header.themeToLight : en.header.themeToDark}
        onClick={onToggleTheme}
      >
        {theme === 'dark' ? en.header.themeIconDark : en.header.themeIconLight}
      </button>
      <a
        className="header-link"
        href={data.index.marketplace.repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={en.header.githubLabel}
      >
        {en.header.github}
      </a>
    </header>
  );
}
