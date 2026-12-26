import { en } from '../i18n/en';
import { useCopy } from '../state/ToastContext';

interface CopyCommandProps {
  command: string;
  /** "primary": accent button next to the box (detail pages); "inline": small button inside the box. */
  variant?: 'primary' | 'inline';
  copyLabel?: string;
}

/** Terminal-style command with a copy control. */
export function CopyCommand({ command, variant = 'inline', copyLabel = en.copy.copy }: CopyCommandProps) {
  const { copy, copiedKey } = useCopy();
  const copied = copiedKey === command;
  const button = (
    <button
      type="button"
      className={variant === 'primary' ? 'button button--primary button--tall' : 'terminal__copy'}
      data-copied={copied || undefined}
      aria-label={en.copy.copyLabel(command)}
      onClick={() => void copy(command, command)}
    >
      {copied ? en.copy.copied : copyLabel}
    </button>
  );
  return (
    <div className={`command command--${variant}`}>
      <div className="terminal">
        <span className="terminal__prompt" aria-hidden="true">
          {en.copy.prompt}
        </span>
        <code className="terminal__cmd">{command}</code>
        {variant === 'inline' && button}
      </div>
      {variant === 'primary' && button}
    </div>
  );
}
