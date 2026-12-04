import { useId, useRef, useState } from 'react';
import type { OfflineNoteVersion, OfflineTrashRecord } from '../lib/offlineArchive.ts';
import type { Note } from '../lib/types.ts';
import './offline-archive.css';

type ArchivePanel = 'history' | 'trash';
type PendingTrashDeletion =
  | { kind: 'one'; record: OfflineTrashRecord }
  | { kind: 'all'; records: OfflineTrashRecord[] };

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function OfflineArchiveControls({
  selectedNote,
  listHistory,
  listTrash,
  onRestoreVersion,
  onRecoverNote,
  onDeleteTrashedNote,
  onEmptyTrash,
}: {
  selectedNote: Note | null;
  listHistory: (noteId: string) => Promise<OfflineNoteVersion[]>;
  listTrash: () => Promise<OfflineTrashRecord[]>;
  onRestoreVersion: (version: OfflineNoteVersion) => Promise<void>;
  onRecoverNote: (record: OfflineTrashRecord) => Promise<void>;
  onDeleteTrashedNote: (record: OfflineTrashRecord) => Promise<void>;
  onEmptyTrash: (records: OfflineTrashRecord[]) => Promise<void>;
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
  const [pendingTrashDeletion, setPendingTrashDeletion] = useState<PendingTrashDeletion | null>(null);

  async function open(next: ArchivePanel) {
    const generation = ++request.current;
    setLoading(true);
    setError('');
    setPreview(null);
    setPendingTrashDeletion(null);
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

  async function runArchiveAction(apply: () => Promise<void>, failureMessage: string, closeOnSuccess = false) {
    if (restoringRef.current) return;
    restoringRef.current = true;
    setRestoring(true);
    setError('');
    try {
      await apply();
      if (closeOnSuccess) dialog.current?.close();
      else {
        setPendingTrashDeletion(null);
        await refreshTrashAfterAction();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : failureMessage);
    } finally {
      restoringRef.current = false;
      setRestoring(false);
    }
  }

  async function refreshTrashAfterAction() {
    const items = await listTrash();
    setTrash(items);
    setPreview(null);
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
        onCancel={(event) => {
          if (restoringRef.current) event.preventDefault();
          else if (pendingTrashDeletion) {
            event.preventDefault();
            setPendingTrashDeletion(null);
            setError('');
          }
        }}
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
        {error && !pendingTrashDeletion && <p role="alert">{error}</p>}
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
                <button className="primary-button" type="button" disabled={restoring} onClick={() => void runArchiveAction(() => onRestoreVersion(preview), 'The offline archive could not be restored.', true)}>
                  Restore this version
                </button>
              </section>
            )}
          </>
        )}
        {!loading && panel === 'trash' && (
          <>
            {pendingTrashDeletion ? (
              <section className="offline-archive-confirmation" role="alertdialog" aria-modal="true" aria-labelledby={`${titleId}-confirm`}>
                <h3 id={`${titleId}-confirm`}>
                  {pendingTrashDeletion.kind === 'all' ? 'Empty Trash permanently?' : 'Delete this note permanently?'}
                </h3>
                <p>This will permanently delete the following note{pendingTrashDeletion.kind === 'all' && pendingTrashDeletion.records.length !== 1 ? 's' : ''} and their saved versions. Attachment files will be retained.</p>
                <ul>
                  {(pendingTrashDeletion.kind === 'all' ? pendingTrashDeletion.records : [pendingTrashDeletion.record]).map((record) => (
                    <li key={`${record.note.id}-${record.deletedAt}`}>{record.note.title || 'Untitled'} · {dateFormat.format(record.deletedAt)}</li>
                  ))}
                </ul>
                {error && <p role="alert">{error}</p>}
                <div className="offline-archive-confirmation-actions">
                  <button className="ghost-button" type="button" autoFocus disabled={restoring} onClick={() => { setPendingTrashDeletion(null); setError(''); }}>
                    Cancel
                  </button>
                  <button
                    className="danger"
                    type="button"
                    disabled={restoring}
                    onClick={() => {
                      const pending = pendingTrashDeletion;
                      if (pending.kind === 'all') void runArchiveAction(() => onEmptyTrash(pending.records), 'Trash could not be emptied.');
                      else void runArchiveAction(() => onDeleteTrashedNote(pending.record), 'The trashed note could not be deleted.');
                    }}
                  >
                    {pendingTrashDeletion.kind === 'all' ? 'Permanently delete all listed notes' : 'Delete note permanently'}
                  </button>
                </div>
              </section>
            ) : (
              <>
            {trash.length === 0 && !error && <p>Trash is empty.</p>}
            {trash.length > 0 && (
              <div className="offline-archive-trash-actions">
                <p>Permanent deletion removes the note and its saved versions. Attachment files are retained.</p>
                <button
                  className="danger"
                  type="button"
                  disabled={restoring}
                  onClick={() => {
                    setPendingTrashDeletion({ kind: 'all', records: trash.map((record) => ({ ...record, note: { ...record.note } })) });
                    setError('');
                  }}
                >
                  Empty trash
                </button>
              </div>
            )}
            <ul className="offline-archive-list">
              {trash.map((record) => (
                <li key={record.note.id}>
                  <span>{record.note.title || 'Untitled'} · {dateFormat.format(record.deletedAt)}</span>
                  <button
                    className="ghost-button"
                    type="button"
                    disabled={restoring}
                    aria-label={`Recover ${record.note.title || 'Untitled'}`}
                    onClick={() => void runArchiveAction(() => onRecoverNote(record), 'The offline archive could not be recovered.', true)}
                  >
                    Recover
                  </button>
                  <button
                    className="danger offline-archive-delete"
                    type="button"
                    disabled={restoring}
                    aria-label={`Permanently delete ${record.note.title || 'Untitled'}`}
                    title="Permanently delete"
                    onClick={() => {
                      setPendingTrashDeletion({ kind: 'one', record: { ...record, note: { ...record.note } } });
                      setError('');
                    }}
                  >
                    Delete permanently
                  </button>
                </li>
              ))}
            </ul>
              </>
            )}
          </>
        )}
        <button className="ghost-button offline-archive-close" type="button" disabled={restoring} onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </div>
  );
}
