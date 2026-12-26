import { render } from '@testing-library/react';
import { App } from '../App';
import type { CatalogData } from '../lib/types';
import type { BodyFetcher } from '../state/CatalogContext';
import { fetchFixtureBody, fixtureData } from './fixtures';

/** Renders the whole app at `hash` with in-memory catalog data. */
export function renderApp(hash = '#/', data: CatalogData = fixtureData(), fetchBody: BodyFetcher = fetchFixtureBody) {
  window.history.replaceState(null, '', `/${hash}`);
  return render(<App data={data} fetchBody={fetchBody} />);
}
