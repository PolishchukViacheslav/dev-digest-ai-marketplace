import type { ReactNode } from 'react';
import { en } from '../i18n/en';
import { siblingUrl } from '../lib/format';
import { pluginHref } from '../lib/routes';
import type { ArtifactRecord, HookHandler } from '../lib/types';
import { useCatalog } from '../state/CatalogContext';
import { KindBadge, StatusBadge } from '../components/Badges';
import { CopyCommand } from '../components/CopyCommand';
import { MarkdownBody } from '../components/MarkdownBody';
import { NotFound } from './NotFoundPage';
import { Section } from '../components/Section';
import { describeArtifact } from '../lib/describe';

export function ArtifactPage({ id }: { id: string }) {
  const { artifacts } = useCatalog();
  const artifact = artifacts.get(id);
  if (!artifact) return <NotFound title={en.artifact.notFoundTitle} body={en.artifact.notFoundBody(id)} />;
  return <ArtifactDetail artifact={artifact} />;
}

function toolsOf(artifact: ArtifactRecord): string[] {
  if (artifact.agent) return artifact.agent.tools;
  if (artifact.skill) return artifact.skill.allowedTools;
  if (artifact.command) return artifact.command.allowedTools;
  if (artifact.mcp) return artifact.mcp.tools;
  return [];
}

function ArtifactDetail({ artifact }: { artifact: ArtifactRecord }) {
  const tools = toolsOf(artifact);
  return (
    <main id="main" className="page page--artifact">
      <nav className="breadcrumb" aria-label={en.artifact.breadcrumb}>
        <a href="#/search">{en.artifact.catalog}</a>
        <span className="faint" aria-hidden="true">
          {' / '}
        </span>
        <a href={pluginHref(artifact.plugin)}>{artifact.pluginDisplayName}</a>
        <span className="faint" aria-hidden="true">
          {' / '}
        </span>
        <span aria-current="page">{artifact.name}</span>
      </nav>

      <div className="artifact-head">
        <KindBadge kind={artifact.kind} />
        <h1>{artifact.displayName}</h1>
        {artifact.invocation && <span className="invocation mono">{artifact.invocation}</span>}
        {artifact.status === 'deprecated' && <StatusBadge status={artifact.status} />}
      </div>
      <p className="detail-head__description">{describeArtifact(artifact)}</p>

      {tools.length > 0 && (
        <div className="tools">
          <h2 className="overline">{en.artifact.toolsTitle}</h2>
          <ul className="tool-chips">
            {tools.map((tool) => (
              <li key={tool} className="tool-chip mono">
                {tool}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="install" aria-label={en.artifact.installTitle}>
        <div className="install__row">
          <CopyCommand command={artifact.installCommand} variant="primary" copyLabel={en.card.copyInstall} />
          <a className="button button--tall" href={artifact.githubUrl} target="_blank" rel="noopener noreferrer">
            {en.artifact.viewSource}
          </a>
        </div>
      </section>

      <Section title={en.artifact.details}>
        <KindDetails artifact={artifact} />
      </Section>

      {(artifact.kind === 'skill' || artifact.kind === 'agent' || artifact.kind === 'command') && (
        <Section title={en.artifact.documentation}>
          <div className="doc-card">
            <MarkdownBody bodyRef={artifact.bodyRef} documentUrl={artifact.githubUrl} empty={en.artifact.noDocumentation} />
          </div>
        </Section>
      )}
    </main>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="facts__item">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function FileList({ files, baseUrl }: { files: string[]; baseUrl: string }) {
  if (files.length === 0) return <span className="faint">{en.artifact.none}</span>;
  return (
    <ul className="plain-list">
      {files.map((file) => (
        <li key={file}>
          <a className="mono small" href={siblingUrl(baseUrl, file)} target="_blank" rel="noopener noreferrer">
            {file}
          </a>
        </li>
      ))}
    </ul>
  );
}

const joinOr = (values: string[], empty: string) => (values.length ? values.join(', ') : empty);

function KindDetails({ artifact }: { artifact: ArtifactRecord }) {
  const t = en.artifact;
  if (artifact.skill) {
    const skill = artifact.skill;
    return (
      <dl className="facts facts--wide">
        <Row label={t.skillTriggers}>
          {skill.triggers.length ? (
            <ul className="trigger-list">
              {skill.triggers.map((trigger) => (
                <li key={trigger}>{trigger}</li>
              ))}
            </ul>
          ) : (
            <span className="faint">{t.skillTriggersNone}</span>
          )}
        </Row>
        <Row label={t.skillScripts}>
          <FileList files={skill.scripts} baseUrl={artifact.githubUrl} />
        </Row>
        <Row label={t.skillReferences}>
          <FileList files={skill.references} baseUrl={artifact.githubUrl} />
        </Row>
        {skill.otherFiles.length > 0 && (
          <Row label={t.skillOtherFiles}>
            <FileList files={skill.otherFiles} baseUrl={artifact.githubUrl} />
          </Row>
        )}
        <Row label={t.skillAllowedTools}>{joinOr(skill.allowedTools, t.none)}</Row>
      </dl>
    );
  }
  if (artifact.agent) {
    const agent = artifact.agent;
    return (
      <dl className="facts facts--wide">
        <Row label={t.agentRole}>{agent.role ?? artifact.description}</Row>
        <Row label={t.agentTools}>{agent.inheritsAllTools ? t.agentToolsInherit : agent.tools.join(', ')}</Row>
        <Row label={t.agentAccess}>
          <span className="access-badge" data-mode={agent.accessMode}>
            {agent.accessMode === 'read-only' ? t.accessReadOnly : t.accessReadWrite}
          </span>
        </Row>
        <Row label={t.agentShell}>{agent.runsShell ? t.yes : t.no}</Row>
        <Row label={t.agentModel}>{agent.model ?? t.modelDefault}</Row>
      </dl>
    );
  }
  if (artifact.command) {
    const command = artifact.command;
    return (
      <dl className="facts facts--wide">
        <Row label={t.commandArgs}>{command.argumentHint ? <code>{command.argumentHint}</code> : t.none}</Row>
        <Row label={t.commandAllowedTools}>{joinOr(command.allowedTools, t.none)}</Row>
        <Row label={t.commandModel}>{command.model ?? t.modelDefault}</Row>
      </dl>
    );
  }
  if (artifact.hook) {
    const hook = artifact.hook;
    return (
      <dl className="facts facts--wide">
        <Row label={t.hookEvent}>
          <code>{hook.event}</code>
        </Row>
        <Row label={t.hookHandlers}>
          <ul className="handler-list">
            {hook.handlers.map((handler, index) => (
              <li key={`${handler.matcher ?? ''}-${index}`} className="handler">
                <HookHandlerFacts handler={handler} />
              </li>
            ))}
          </ul>
        </Row>
        <Row label={t.hookSource}>
          <a className="mono small" href={artifact.githubUrl} target="_blank" rel="noopener noreferrer">
            {hook.source}
          </a>
        </Row>
      </dl>
    );
  }
  if (artifact.mcp) {
    const mcp = artifact.mcp;
    return (
      <dl className="facts facts--wide">
        <Row label={t.mcpServer}>
          <code>{mcp.server}</code>
        </Row>
        <Row label={t.mcpTransport}>{mcp.transport}</Row>
        {mcp.command && (
          <Row label={t.mcpCommand}>
            <pre className="code-block">{[mcp.command, ...mcp.args].join(' ')}</pre>
          </Row>
        )}
        {mcp.url && (
          <Row label={t.mcpUrl}>
            <code className="break">{mcp.url}</code>
          </Row>
        )}
        <Row label={t.mcpAuth}>
          <Declared value={mcp.auth} />
        </Row>
        <Row label={t.mcpDataAccessed}>
          <Declared value={mcp.dataAccessed} />
        </Row>
        <Row label={t.mcpTools}>{joinOr(mcp.tools, t.mcpToolsRuntime)}</Row>
        <Row label={t.mcpCredentials}>{mcp.credentials}</Row>
        <Row label={t.mcpSource}>
          <a className="mono small" href={artifact.githubUrl} target="_blank" rel="noopener noreferrer">
            {mcp.source}
          </a>
        </Row>
      </dl>
    );
  }
  return null;
}

/** A value the plugin declares in plugin.json metadata.permissions, or a warning that it does not. */
function Declared({ value }: { value: string | null }) {
  if (value) return <>{value}</>;
  return <span className="undeclared">{en.artifact.notDeclared}</span>;
}

function HookHandlerFacts({ handler }: { handler: HookHandler }) {
  const t = en.artifact;
  return (
    <dl className="handler__facts">
      <div className="handler__fact">
        <dt>{t.hookMatcher}</dt>
        <dd>
          <code>{handler.matcher ?? t.hookAnyMatcher}</code>
        </dd>
      </div>
      <div className="handler__fact">
        <dt>{t.hookCommand}</dt>
        <dd>
          <span className="small faint">
            {`${t.hookType}: ${handler.type}`}
            {handler.timeout !== null && ` ${en.common.separator} ${t.hookTimeout(handler.timeout)}`}
          </span>
          {handler.command ? <pre className="code-block">{handler.command}</pre> : <span className="faint">{t.none}</span>}
        </dd>
      </div>
      <div className="handler__fact">
        <dt>{t.hookSideEffects}</dt>
        <dd>
          <Declared value={handler.sideEffects} />
        </dd>
      </div>
    </dl>
  );
}
