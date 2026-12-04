import { useEffect, useId, useRef, useState } from 'react';
import { displayShortcut, findMarkdownActions } from './markdownCommands';
import type { MarkdownAction } from './markdownCommands';

export function MarkdownCommandPalette({
  actions,
  onClose,
  onRun,
}: {
  actions: readonly MarkdownAction[];
  onClose: () => void;
  onRun: (action: MarkdownAction) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const queryRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const id = useId();
  const matches = findMarkdownActions(actions, query);
  const index = Math.min(activeIndex, matches.length - 1);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.showModal();
    queryRef.current?.focus();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [index, query]);

  function run(action: MarkdownAction) {
    dialogRef.current?.close();
    onRun(action);
  }

  return (
    <dialog
      ref={dialogRef}
      className="markdown-command-palette"
      aria-labelledby={`${id}-title`}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className="markdown-command-palette-header">
        <h2 id={`${id}-title`}>Command palette</h2>
        <button type="button" aria-label="Close command palette" title="Close" onClick={() => dialogRef.current?.close()}>×</button>
      </div>
      <input
        ref={queryRef}
        role="combobox"
        aria-label="Find a command"
        aria-expanded="true"
        aria-autocomplete="list"
        aria-controls={`${id}-results`}
        aria-activedescendant={index < 0 ? undefined : `${id}-action-${index}`}
        placeholder="Find a command…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || index < 0) return;

          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const offset = event.key === 'ArrowDown' ? 1 : -1;
            setActiveIndex((index + offset + matches.length) % matches.length);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            run(matches[index]);
          }
        }}
      />
      <ul id={`${id}-results`} role="listbox" aria-label="Matching commands">
        {matches.map((action, position) => (
          <li
            key={action.title}
            id={`${id}-action-${position}`}
            role="option"
            aria-selected={position === index}
            ref={position === index ? activeRef : undefined}
            onClick={() => run(action)}
          >
            <span>{action.title}</span>
            {action.shortcut && <kbd>{displayShortcut(action.shortcut)}</kbd>}
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p role="status">No matching commands.</p>}
    </dialog>
  );
}
