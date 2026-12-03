import { useEffect, useRef, useState } from 'react';
import { isolateHistory } from '@codemirror/commands';
import { Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import {
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  findMarkdownTableTarget,
  formatMarkdownTable,
} from '../../lib/markdownTable.ts';
import type { MarkdownTable, TableAlignment } from '../../lib/markdownTable.ts';
import './markdown-table-editor.css';

export interface MarkdownTableSession {
  table: MarkdownTable | null;
  existing: boolean;
  error: string;
  apply: (draft: MarkdownTable) => string;
  focusSource: () => void;
}

export function createMarkdownTableSession(view: EditorView): MarkdownTableSession {
  const source = view.state.doc;
  const target = findMarkdownTableTarget(view.state);

  function focusSource() {
    requestAnimationFrame(() => {
      if (view.dom.isConnected) view.focus();
    });
  }

  if (typeof target === 'string') {
    return { table: null, existing: false, error: target, apply: () => target, focusSource };
  }

  return {
    table: target.table,
    existing: target.existing,
    error: '',
    focusSource,
    apply(draft) {
      if (view.state.doc !== source || view.state.readOnly || !view.dom.isConnected) {
        return 'The Markdown changed while the table editor was open. Close it and try again.';
      }
      if (target.existing && draft === target.table) return '';

      const tableMarkdown = formatMarkdownTable(draft, target.linePrefix);
      const insert = target.before + tableMarkdown + target.after;
      view.dispatch({
        changes: { from: target.from, to: target.to, insert },
        selection: { anchor: target.from + target.before.length + tableMarkdown.length },
        scrollIntoView: true,
        annotations: [Transaction.userEvent.of('input.table'), isolateHistory.of('full')],
      });
      return '';
    },
  };
}

function replaceItem<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, itemIndex) => itemIndex === index ? value : item);
}

export function MarkdownTableEditor({ session, onClose }: { session: MarkdownTableSession; onClose: () => void }) {
  const modalRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(session.table);
  const [error, setError] = useState(session.error);

  useEffect(() => {
    const modal = modalRef.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  function close() {
    onClose();
    session.focusSource();
  }

  function update(updateDraft: (table: MarkdownTable) => MarkdownTable) {
    setDraft((table) => table ? updateDraft(table) : null);
  }

  return (
    <dialog
      ref={modalRef}
      className="markdown-table-dialog"
      aria-labelledby="markdown-table-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!draft) return;
        const message = session.apply(draft);
        if (message) setError(message);
        else close();
      }}>
        <h2 id="markdown-table-editor-title">{session.existing ? 'Edit Markdown table' : 'Insert Markdown table'}</h2>
        {error && <p role="alert">{error}</p>}
        {draft && (
          <>
            <div className="markdown-table-grid" role="region" aria-label="Table cells" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="row">Header</th>
                    {draft.headers.map((header, column) => (
                      <th key={column} scope="col">
                        <input value={header} aria-label={`Header ${column + 1}`} onChange={(event) => {
                          const value = event.currentTarget.value;
                          update((table) => ({ ...table, headers: replaceItem(table.headers, column, value) }));
                        }} />
                        <div className="markdown-table-column-actions">
                          <select
                            value={draft.alignments[column]}
                            aria-label={`Alignment for column ${column + 1}`}
                            onChange={(event) => {
                              const value = event.currentTarget.value as TableAlignment;
                              update((table) => ({ ...table, alignments: replaceItem(table.alignments, column, value) }));
                            }}
                          >
                            <option value="default">Default</option>
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                          <button
                            type="button"
                            title={`Remove column ${column + 1}`}
                            aria-label={`Remove column ${column + 1}`}
                            disabled={draft.headers.length === 1}
                            onClick={() => update((table) => ({
                              headers: table.headers.filter((_, index) => index !== column),
                              alignments: table.alignments.filter((_, index) => index !== column),
                              rows: table.rows.map((row) => row.filter((_, index) => index !== column)),
                            }))}
                          >×</button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draft.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      <th scope="row">
                        <button
                          type="button"
                          title={`Remove row ${rowIndex + 1}`}
                          aria-label={`Remove row ${rowIndex + 1}`}
                          onClick={() => update((table) => ({ ...table, rows: table.rows.filter((_, index) => index !== rowIndex) }))}
                        >× {rowIndex + 1}</button>
                      </th>
                      {row.map((cell, column) => (
                        <td key={column}>
                          <input value={cell} aria-label={`Row ${rowIndex + 1}, column ${column + 1}`} onChange={(event) => {
                            const value = event.currentTarget.value;
                            update((table) => ({
                              ...table,
                              rows: replaceItem(table.rows, rowIndex, replaceItem(table.rows[rowIndex], column, value)),
                            }));
                          }} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="markdown-table-actions">
              <button type="button" disabled={draft.rows.length >= MAX_TABLE_ROWS} onClick={() => update((table) => ({
                ...table,
                rows: [...table.rows, table.headers.map(() => '')],
              }))}>Add row</button>
              <button type="button" disabled={draft.headers.length >= MAX_TABLE_COLUMNS} onClick={() => update((table) => ({
                headers: [...table.headers, `Column ${table.headers.length + 1}`],
                alignments: [...table.alignments, 'default'],
                rows: table.rows.map((row) => [...row, '']),
              }))}>Add column</button>
            </div>
          </>
        )}
        <div className="markdown-table-actions markdown-table-footer">
          <button type="button" onClick={close}>{draft ? 'Cancel' : 'Close'}</button>
          {draft && <button type="submit" className="markdown-table-apply">{session.existing ? 'Apply' : 'Insert table'}</button>}
        </div>
      </form>
    </dialog>
  );
}
