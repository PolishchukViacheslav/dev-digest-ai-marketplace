import { en } from '../i18n/en';
import type { Kind, Status } from '../lib/types';

export function KindBadge({ kind }: { kind: Kind }) {
  return (
    <span className="kind-badge" data-kind={kind}>
      {en.kinds.badge[kind]}
    </span>
  );
}

export function KindDot({ kind }: { kind: Kind }) {
  return <span className="kind-dot" data-kind={kind} aria-hidden="true" />;
}

export function VersionBadge({ version }: { version: string | null }) {
  return <span className="version-badge">{version ? en.plugin.version(version) : en.plugin.noVersion}</span>;
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="status-badge" data-status={status}>
      {en.statuses[status]}
    </span>
  );
}
