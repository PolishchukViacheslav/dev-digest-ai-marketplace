import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { en } from '../i18n/en';
import { navigate, recordHref } from '../lib/routes';
import { quickSearch } from '../lib/search';
import { useCatalog } from '../state/CatalogContext';
import { KindDot } from './Badges';

/** ⌘K / Ctrl+K palette (docs/SITE-SPEC.md §6). Mounted only while open. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { engine, records } = useCatalog();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => quickSearch(engine, records, query), [engine, records, query]);
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    return () => previous?.focus();
  }, []);

  const open = (index: number) => {
    const record = results[index];
    if (!record) return;
    onClose();
    navigate(recordHref(record));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((activeIndex + 1) % Math.max(results.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((activeIndex - 1 + results.length) % Math.max(results.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(activeIndex);
    }
  };

  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <div className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={en.palette.label}>
        <div className="palette__search">
          <span className="faint" aria-hidden="true">
            {en.header.searchIcon}
          </span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={results.length ? optionId(activeIndex) : undefined}
            aria-autocomplete="list"
            aria-label={en.palette.inputLabel}
            placeholder={en.palette.placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <kbd className="kbd">{en.palette.esc}</kbd>
        </div>
        <div className="palette__results">
          {results.length > 0 ? (
            <ul id={listId} role="listbox" aria-label={en.palette.resultsLabel}>
              {results.map((record, index) => (
                <li
                  key={record.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  className="palette__option"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => open(index)}
                >
                  <KindDot kind={record.kind} />
                  <span className="palette__label">
                    <span className="palette__name">{record.displayName}</span>{' '}
                    <span className="faint small">
                      {en.common.separator} {record.kind === 'plugin' ? en.palette.pluginMeta : record.pluginDisplayName}
                    </span>
                  </span>
                  <span className="mono faint small">{en.kinds.badge[record.kind]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="palette__empty">{en.palette.nothing}</p>
          )}
        </div>
      </div>
    </div>
  );
}
