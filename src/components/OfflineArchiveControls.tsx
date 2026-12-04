import { useId, useRef, useState } from 'react';
import type { OfflineNoteVersion, OfflineTrashRecord } from '../lib/offlineArchive.ts';
import type { Note } from '../lib/types.ts';
import './offline-archive.css';

type ArchivePanel = 'history' | 'trash';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function OfflineArchiveControls({
  selectedNote,
  listHistory,
  listTrash,
  onRestoreVersion,
  onRecoverNote,
}: {
  selectedNote: Note | null;
  listHistory: (noteId: string) => Promise<OfflineNoteVersion[]>;
  listTrash: () => Promise<OfflineTrashRecord[]>;
  onRestoreVersion: (version: OfflineNoteVersion) => Promise<void>;
  onRecoverNote: (record: OfflineTrashRecord) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const restoringRef = useRef(false);
  const titleId = useId();
  const [panel, setPanel] = useState<ArchivePanel>('trash');
  const [versions, setVersions] = useState<OfflineNoteVersion[]>([]);
  const [trash, setTrash] = useState<OfflineTrashRecord[]>([]);
  const [preview, setPreview] = useState<OfflineNoteVersion | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');

  async function open(next: ArchivePanel) {
    const generation = ++request.current;
    setLoading(true);
    setError('');
    setPreview(null);
    setVersions([]);
    setTrash([]);
    setPanel(next);
    dialog.current?.showModal();
    try {
      if (next === 'history' && selectedNote) {
        const items = await listHistory(selectedNote.id);
        if (request.current === generation) setVersions(items);
      } else {
        const items = await listTrash();
        if (request.current === generation) setTrash(items);
      }
    } catch (cause) {
      if (request.current === generation) {
        setError(cause instanceof Error ? cause.message : 'The offline archive could not be opened.');
      }
    } finally {
      if (request.current === generation) setLoading(false);
    }
  }

  async function restore(apply: () => Promise<void>) {
    if (restoringRef.current) return;
    restoringRef.current = true;
    setRestoring(true);
    setError('');
    try {
      await apply();
      dialog.current?.close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The offline archive could not be restored.');
    } finally {
      restoringRef.current = false;
      setRestoring(false);
    }
  }

  return (
    <div className="offline-archive-actions" aria-label="Offline archive">
      <button className="ghost-button compact" type="button" disabled={!selectedNote} onClick={() => void open('history')}>
        History
      </button>
      <button className="ghost-button compact" type="button" onClick={() => void open('trash')}>
        Trash
      </button>
      <dialog
        className="offline-archive-dialog"
        aria-labelledby={titleId}
        ref={dialog}
        onCancel={(event) => { if (restoringRef.current) event.preventDefault(); }}
        onClick={(event) => {
          if (event.target === dialog.current && !restoringRef.current) dialog.current.close();
        }}
        onClose={() => { request.current++; }}
      >
        <header className="offline-archive-heading">
          <h2 id={titleId}>{panel === 'history' ? 'Note history' : 'Trash'}</h2>
          <button className="ghost-button compact" type="button" aria-label={`Close ${panel === 'history' ? 'note history' : 'Trash'}`} title="Close" disabled={restoring} onClick={() => dialog.current?.close()}>×</button>
        </header>
        {loading && <p role="status">Loading offline archive…</p>}
        {error && <p role="alert">{error}</p>}
        {!loading && panel === 'history' && (
          <>
            {versions.length === 0 && !error && <p>No earlier versions are saved for this note.</p>}
            <ul className="offline-archive-list">
              {versions.map((item) => (
                <li key={item.id}>
                  <button
                    className="ghost-button"
                    type="button"
                    aria-pressed={preview?.id === item.id}
                    disabled={restoring}
                    onClick={() => setPreview(item)}
                  >
                    {dateFormat.format(item.savedAt)} · {item.note.title || 'Untitled'}
                  </button>
                </li>
              ))}
            </ul>
            {preview && (
              <section aria-label="Earlier Markdown" className="offline-archive-preview">
                <pre>{preview.note.content}</pre>
                <button className="primary-button" type="button" disabled={restoring} onClick={() => void restore(() => onRestoreVersion(preview))}>
                  Restore this version
                </button>
              </section>
            )}
          </>
        )}
        {!loading && panel === 'trash' && (
          <>
            {trash.length === 0 && !error && <p>Trash is empty.</p>}
            <ul className="offline-archive-list">
              {trash.map((record) => (
                <li key={record.note.id}>
                  <span>{record.note.title || 'Untitled'} · {dateFormat.format(record.deletedAt)}</span>
                  <button
                    className="ghost-button"
                    type="button"
                    disabled={restoring}
                    aria-label={`Recover ${record.note.title || 'Untitled'}`}
                    onClick={() => void restore(() => onRecoverNote(record))}
                  >
                    Recover
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button className="ghost-button offline-archive-close" type="button" disabled={restoring} onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </div>
  );
}
