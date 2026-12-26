import { useMemo, type ReactNode } from 'react';
import { en } from '../i18n/en';
import { compatibilityUrl, formatDate, readmeUrl, shortSha } from '../lib/format';
import { artifactHref, pluginHref } from '../lib/routes';
import { COMPONENT_KINDS, type ArtifactRecord, type PluginRecord } from '../lib/types';
import { useCatalog } from '../state/CatalogContext';
import { KindDot, StatusBadge, VersionBadge } from '../components/Badges';
import { CopyCommand } from '../components/CopyCommand';
import { Markdown, MarkdownBody } from '../components/MarkdownBody';
import { DependencyGraph } from './plugin/DependencyGraph';
import { NotFound } from './NotFoundPage';
import { BackLink, Section } from '../components/Section';
import { describeArtifact } from '../lib/describe';

export function PluginPage({ name }: { name: string }) {
  const { plugins } = useCatalog();
  const plugin = plugins.get(name);
  if (!plugin) return <NotFound title={en.plugin.notFoundTitle} body={en.plugin.notFoundBody(name)} />;
  return <PluginDetail plugin={plugin} />;
}

function PluginDetail({ plugin }: { plugin: PluginRecord }) {
  const { artifacts, data } = useCatalog();
  const components = useMemo(
    () => plugin.artifactIds.map((id) => artifacts.get(id)).filter((item): item is ArtifactRecord => Boolean(item)),
    [plugin, artifacts],
  );
  const releases = useMemo(() => data.releases.filter((release) => release.plugin === plugin.name), [data.releases, plugin]);
  const updated = formatDate(plugin.updated);

  return (
    <main id="main" className="page page--detail">
      <BackLink />
      <div className="detail-head">
        <div className="detail-head__icon" aria-hidden="true">
          {en.plugin.icon}
        </div>
        <div className="detail-head__text">
          <div className="detail-head__title-row">
            <h1>{plugin.displayName}</h1>
            <VersionBadge version={plugin.version} />
            <span className="compat-badge" data-known={plugin.compatibility.claudeCode !== null || undefined}>
              {plugin.compatibility.label === 'unknown'
                ? en.plugin.compatibilityUnknown
                : en.plugin.compatibility(plugin.compatibility.label)}
            </span>
            <StatusBadge status={plugin.status} />
          </div>
          <p className="detail-head__description">{plugin.description}</p>
          <p className="detail-head__meta mono">{en.plugin.meta(plugin.author, updated)}</p>
        </div>
      </div>

      {plugin.deprecation && <DeprecationNotice deprecation={plugin.deprecation} />}

      <section className="install" aria-label={en.plugin.installTitle}>
        <div className="install__row">
          <CopyCommand command={plugin.installCommand} variant="primary" copyLabel={en.card.copyInstall} />
          <a className="button button--tall" href={plugin.githubUrl} target="_blank" rel="noopener noreferrer">
            {en.plugin.viewOnGithub}
          </a>
        </div>
        <p className="install__caption muted small">{en.plugin.installCli}</p>
        <CopyCommand command={plugin.cliInstallCommand} />
      </section>

      <Section title={en.plugin.facts}>
        <Facts plugin={plugin} />
      </Section>

      <Section title={en.plugin.permissions}>
        <Permissions plugin={plugin} />
      </Section>

      <Section title={en.plugin.composition}>
        <Composition components={components} />
      </Section>

      <Section title={en.plugin.dependencies}>
        <DependencyGraph plugin={plugin} />
      </Section>

      <Section title={en.plugin.readme}>
        <div className="doc-card">
          <MarkdownBody bodyRef={plugin.bodyRef} documentUrl={readmeUrl(plugin.githubUrl)} empty={en.plugin.noReadme} />
        </div>
      </Section>

      <Section title={en.plugin.changelog}>
        {releases.length === 0 ? (
          <p className="muted">{en.plugin.noChangelog}</p>
        ) : (
          <ul className="changelog">
            {releases.map((release) => (
              <li key={release.id} className="changelog__entry">
                <div className="changelog__head">
                  <span className="mono changelog__version">{en.plugin.version(release.version)}</span>
                  <span className="faint small">{formatDate(release.date) ?? en.whatsNew.noDate}</span>
                  {release.tag && release.url ? (
                    <a className="tag-chip mono" href={release.url} target="_blank" rel="noopener noreferrer"
                      aria-label={en.plugin.tagLabel(release.tag)}>
                      {release.sha ? shortSha(release.sha) : release.tag}
                    </a>
                  ) : (
                    <span className="tag-chip tag-chip--muted mono">{en.plugin.untagged}</span>
                  )}
                </div>
                <p className="changelog__summary">{release.summary}</p>
                {release.notes && (
                  <details className="changelog__notes">
                    <summary>{en.plugin.releaseNotes}</summary>
                    <Markdown markdown={release.notes} documentUrl={`${plugin.githubUrl.replace('/tree/', '/blob/')}/CHANGELOG.md`} />
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {plugin.compatibility.bodyRef && (
        <Section title={en.plugin.compatibilityNotes}>
          <details className="doc-card doc-card--collapsible">
            <summary>{plugin.compatibility.label}</summary>
            <MarkdownBody bodyRef={plugin.compatibility.bodyRef} documentUrl={compatibilityUrl(plugin.githubUrl)} empty="" />
          </details>
        </Section>
      )}
    </main>
  );
}

function DeprecationNotice({ deprecation }: { deprecation: NonNullable<PluginRecord['deprecation']> }) {
  return (
    <div className="notice notice--warn" role="note">
      <strong>{en.plugin.deprecatedTitle}</strong>
      <span>
        {deprecation.since && ` ${en.plugin.deprecatedSince(deprecation.since)}`}
        {deprecation.supportedUntil && ` ${en.plugin.deprecatedUntil(deprecation.supportedUntil)}`}
      </span>
      {deprecation.replacement && (
        <span>
          {` ${en.plugin.deprecatedReplacement} `}
          <a href={pluginHref(deprecation.replacement)}>{deprecation.replacement}</a>
        </span>
      )}
    </div>
  );
}

function Facts({ plugin }: { plugin: PluginRecord }) {
  const none = en.plugin.none;
  const evalReport = plugin.lastEval;
  return (
    <dl className="facts">
      <Fact label={en.plugin.owner}>{plugin.owner ?? none}</Fact>
      <Fact label={en.plugin.backupOwner}>{plugin.backupOwner ?? none}</Fact>
      <Fact label={en.plugin.support}>
        {plugin.support ? <ExternalOrText value={plugin.support} /> : none}
      </Fact>
      <Fact label={en.plugin.status}>
        <StatusBadge status={plugin.status} />
      </Fact>
      <Fact label={en.plugin.compatibilityLabel}>{plugin.compatibility.label === 'unknown' ? none : plugin.compatibility.label}</Fact>
      <Fact label={en.plugin.lastEval}>
        {evalReport ? (
          <span className="eval" data-current={evalReport.isCurrent || undefined}>
            <a href={evalReport.reportUrl} target="_blank" rel="noopener noreferrer">
              {en.plugin.lastEvalValue(evalReport.passed, evalReport.cases)}
            </a>
            <span className="faint small"> {en.plugin.lastEvalFor(evalReport.version, evalReport.date)}</span>
            {!evalReport.isCurrent && <span className="warn small"> {en.plugin.lastEvalOutdated}</span>}
          </span>
        ) : (
          <span className="faint">{en.plugin.lastEvalNone}</span>
        )}
      </Fact>
      <Fact label={en.plugin.sourceCommit}>
        {plugin.sourceCommit ? (
          <a className="mono" href={plugin.sourceCommit.url} target="_blank" rel="noopener noreferrer">
            {shortSha(plugin.sourceCommit.sha)}
          </a>
        ) : (
          <span className="faint">{en.plugin.sourceCommitNone}</span>
        )}
        {plugin.sourceCommit?.date && <span className="faint small"> {formatDate(plugin.sourceCommit.date)}</span>}
      </Fact>
      <Fact label={en.plugin.license}>{plugin.license ?? none}</Fact>
      <Fact label={en.plugin.category}>{plugin.category ?? none}</Fact>
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="facts__item">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ExternalOrText({ value }: { value: string }) {
  if (/^https?:\/\//i.test(value)) {
    return (
      <a href={value} target="_blank" rel="noopener noreferrer" className="break">
        {value.replace(/^https?:\/\//i, '')}
      </a>
    );
  }
  return <span className="break">{value}</span>;
}

function Permissions({ plugin }: { plugin: PluginRecord }) {
  const permissions = plugin.permissions;
  if (!permissions) return <p className="muted">{en.plugin.permissionsMissing}</p>;
  const none = en.plugin.none;
  return (
    <dl className="facts facts--wide">
      <Fact label={en.plugin.filesystem}>{permissions.filesystem ?? none}</Fact>
      <Fact label={en.plugin.shell}>{permissions.shell ?? none}</Fact>
      <Fact label={en.plugin.network}>
        {permissions.network ?? none}
        {plugin.networkHosts.length > 0 && (
          <span className="mono small"> {`${en.plugin.networkHosts}: ${plugin.networkHosts.join(', ')}`}</span>
        )}
      </Fact>
      <Fact label={en.plugin.secrets}>
        {permissions.secrets.length ? (
          <ul className="plain-list">
            {permissions.secrets.map((secret) => (
              <li key={secret} className="mono small">
                {secret}
              </li>
            ))}
          </ul>
        ) : (
          en.plugin.noSecrets
        )}
      </Fact>
    </dl>
  );
}

function Composition({ components }: { components: ArtifactRecord[] }) {
  const groups = COMPONENT_KINDS.map((kind) => ({ kind, items: components.filter((item) => item.kind === kind) }))
    .filter((group) => group.items.length > 0);
  if (groups.length === 0) return <p className="muted">{en.plugin.compositionEmpty}</p>;
  return (
    <div className="composition">
      {groups.map((group) => (
        <div key={group.kind} className="composition__group">
          <h3 className="composition__title">
            <KindDot kind={group.kind} />
            <span className="overline">{en.kinds.plural[group.kind]}</span>
            <span className="mono faint small">{group.items.length}</span>
          </h3>
          <div className="composition__grid">
            {group.items.map((item) => (
              <a key={item.id} className="component-card" href={artifactHref(item.id)}>
                <span className="component-card__head">
                  <span className="component-card__name">{item.displayName}</span>
                  {item.invocation && <span className="mono accent small truncate" title={item.invocation}>{item.invocation}</span>}
                </span>
                <span className="component-card__description">
                  {describeArtifact(item)}
                </span>
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
