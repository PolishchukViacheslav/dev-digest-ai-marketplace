import { en } from '../i18n/en';
import { useCatalog } from '../state/CatalogContext';
import { CopyCommand } from '../components/CopyCommand';
import { entryPointPlugin } from '../lib/graph';

export function GettingStartedPage() {
  const { data } = useCatalog();
  const { marketplace, plugins } = data.index;
  const source = marketplace.repoSlug ?? marketplace.repoUrl;
  const example = entryPointPlugin(plugins)?.name ?? en.gettingStarted.pluginPlaceholder;
  const t = en.gettingStarted;

  const commands = [
    `/plugin marketplace add ${source}`,
    `/plugin install ${example}@${marketplace.name}`,
    '/reload-plugins',
  ];
  const settings = JSON.stringify(
    {
      extraKnownMarketplaces: {
        [marketplace.name]: {
          source: marketplace.repoSlug ? { source: 'github', repo: marketplace.repoSlug } : { source: 'git', url: marketplace.repoUrl },
          autoUpdate: true,
        },
      },
    },
    null,
    2,
  );

  return (
    <main id="main" className="page page--narrow">
      <a className="back-link" href="#/">
        {t.back}
      </a>
      <h1 className="page-title">{t.title}</h1>
      <p className="muted page-subtitle">{t.subtitle}</p>

      <ol className="steps">
        {t.steps.map((step, index) => (
          <li key={step.title} className="step">
            <span className="step__number mono" aria-hidden="true">
              {t.stepNumber(index + 1)}
            </span>
            <div className="step__body">
              <h2 className="step__title">{step.title}</h2>
              <p className="muted small">{step.description}</p>
              <CopyCommand command={commands[index] ?? ''} />
            </div>
          </li>
        ))}
      </ol>

      <section className="guide-section">
        <h2>{t.projectScopeTitle}</h2>
        <p className="muted small">{t.projectScopeBody}</p>
        <CopyCommand command={`claude plugin install ${example}@${marketplace.name} --scope project`} />
      </section>

      <section className="guide-section">
        <h2>{t.checkTitle}</h2>
        <p className="muted small">{t.checkBody}</p>
        <CopyCommand command="claude plugin list --json" />
      </section>

      <section className="guide-section">
        <h2>{t.autoUpdateTitle}</h2>
        <p className="muted small">{t.autoUpdateBody}</p>
        <pre className="code-block">{settings}</pre>
      </section>

      <div className="note-card">
        <p>
          <strong>{t.updateTitle}</strong> {t.updateBody}
        </p>
        <p className="muted small">{t.marketplaceUpdateLabel}</p>
        <CopyCommand command={`/plugin marketplace update ${marketplace.name}`} />
        <p className="muted small">{t.pluginUpdateLabel}</p>
        <CopyCommand command={`claude plugin update ${example}@${marketplace.name}`} />
      </div>
    </main>
  );
}
