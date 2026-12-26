import { useCallback, useEffect, useState } from 'react';
import { en } from './i18n/en';
import { formatDate, shortSha } from './lib/format';
import type { Route } from './lib/routes';
import { applyTheme, readStoredTheme, storeTheme, type Theme } from './lib/theme';
import type { CatalogData } from './lib/types';
import { useRoute } from './lib/useRoute';
import { CatalogProvider, useCatalog, useCatalogLoader, type BodyFetcher } from './state/CatalogContext';
import { ToastProvider } from './state/ToastContext';
import { CommandPalette } from './components/CommandPalette';
import { Header } from './components/Header';
import { ArtifactPage } from './pages/ArtifactPage';
import { GettingStartedPage } from './pages/GettingStartedPage';
import { HomePage } from './pages/HomePage';
import { NotFound } from './pages/NotFoundPage';
import { PluginPage } from './pages/PluginPage';
import { SearchPage } from './pages/SearchPage';
import { WhatsNewPage } from './pages/WhatsNewPage';

interface AppProps {
  /** Pre-loaded catalog (tests); production fetches index.json and releases.json. */
  data?: CatalogData;
  fetchBody?: BodyFetcher;
}

export function App({ data, fetchBody }: AppProps) {
  const { state, retry } = useCatalogLoader(data, fetchBody);
  const [theme, setTheme] = useState<Theme>(readStoredTheme);

  useEffect(() => applyTheme(theme), [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      storeTheme(next);
      return next;
    });
  }, []);

  if (state.status === 'loading') {
    return (
      <p className="app-status" aria-busy="true">
        {en.app.loading}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="app-status" role="alert">
        <p>{en.app.loadError}</p>
        <button type="button" className="button button--medium" onClick={retry}>
          {en.app.retry}
        </button>
      </div>
    );
  }
  return (
    <CatalogProvider catalog={state.catalog}>
      <ToastProvider>
        <Shell theme={theme} onToggleTheme={toggleTheme} />
      </ToastProvider>
    </CatalogProvider>
  );
}

function Shell({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const route = useRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pageKey = route.name === 'search' ? 'search' : JSON.stringify(route);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (pageKey !== 'search') window.scrollTo(0, 0);
  }, [pageKey]);

  useEffect(() => {
    document.title = en.app.title;
  }, []);

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}>
        {en.app.skipToContent}
      </a>
      <Header route={route} theme={theme} onToggleTheme={onToggleTheme} onOpenPalette={() => setPaletteOpen(true)} />
      <Page route={route} />
      <Footer />
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <HomePage />;
    case 'search':
      return <SearchPage params={route.params} />;
    case 'plugin':
      return <PluginPage key={route.plugin} name={route.plugin} />;
    case 'artifact':
      return <ArtifactPage key={route.id} id={route.id} />;
    case 'whats-new':
      return <WhatsNewPage />;
    case 'getting-started':
      return <GettingStartedPage />;
    case 'not-found':
      return <NotFound />;
  }
}

function Footer() {
  const { data } = useCatalog();
  const { marketplace, generatedAt } = data.index;
  return (
    <footer className="site-footer">
      <nav aria-label={en.header.navLabel} className="site-footer__nav">
        <a href="#/whats-new">{en.header.navWhatsNew}</a>
        <a href="#/getting-started">{en.header.navGettingStarted}</a>
        <a href={`${import.meta.env.BASE_URL}feed.xml`}>{en.whatsNew.rss}</a>
      </nav>
      <p className="faint small mono">
        {en.footer.built(formatDate(generatedAt) ?? generatedAt, marketplace.commit ? shortSha(marketplace.commit) : null)}
      </p>
    </footer>
  );
}
