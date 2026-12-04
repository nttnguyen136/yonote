import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { BulkMarkdownImport, ExportedDiagramSources } from '../lib/bulkMarkdown';
import type { LocalMarkdownPreview } from '../lib/markdownImport';
import type { Note } from '../lib/types';
import type { OfflineAttachment } from '../lib/offlineAttachments';
import { AppIcon } from './AppIcon';
import './bulk-markdown.css';

interface BulkMarkdownControlsProps {
  notes: readonly Pick<Note, 'id' | 'title' | 'content'>[];
  diagrams?: ExportedDiagramSources;
  onImport?: (notes: readonly LocalMarkdownPreview[]) => Promise<void>;
  readAttachments?: () => Promise<OfflineAttachment[]>;
  disabled?: boolean;
}

type BusyAction = 'reading' | 'importing' | 'exporting';

export function BulkMarkdownControls({ notes, diagrams, onImport, readAttachments, disabled }: BulkMarkdownControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const generationRef = useRef(0);
  const [preview, setPreview] = useState<BulkMarkdownImport | null>(null);
  const [busy, setBusy] = useState<BusyAction | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const controlsDisabled = disabled || busy !== null;

  useEffect(() => () => {
    generationRef.current += 1;
  }, []);

  async function readFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;

    const generation = generationRef.current;
    setBusy('reading');
    setMessage('Reading Markdown files…');
    setError('');
    setPreview(null);

    try {
      const { prepareBulkMarkdownImport } = await import('../lib/bulkMarkdown');
      const result = await prepareBulkMarkdownImport(files);
      if (generationRef.current !== generation) return;
      setPreview(result);
      setMessage(`${result.accepted.length} ready to import · ${result.rejected.length} skipped`);
    } catch {
      if (generationRef.current !== generation) return;
      setMessage('');
      setError('Unable to prepare the selected files.');
    } finally {
      if (generationRef.current === generation) setBusy(null);
    }
  }

  async function applyImport() {
    if (!preview?.accepted.length || !onImport) return;
    const generation = generationRef.current;
    setBusy('importing');
    setError('');
    setMessage('Importing notes…');

    try {
      await onImport(preview.accepted);
      if (generationRef.current !== generation) return;
      const count = preview.accepted.length;
      setMessage(`Imported ${count} ${count === 1 ? 'note' : 'notes'}.`);
      setPreview(preview.rejected.length ? { accepted: [], rejected: preview.rejected } : null);
    } catch (cause) {
      if (generationRef.current !== generation) return;
      setMessage('');
      setError(cause instanceof Error ? cause.message : 'Unable to import these notes.');
    } finally {
      if (generationRef.current === generation) setBusy(null);
    }
  }

  async function downloadZip() {
    const generation = generationRef.current;
    setBusy('exporting');
    setError('');
    setMessage('Preparing workspace ZIP…');

    try {
      const { exportMarkdownZip } = await import('../lib/bulkMarkdown');
      const archive = await exportMarkdownZip(notes, diagrams, await readAttachments?.());
      if (generationRef.current !== generation) return;

      const url = URL.createObjectURL(new Blob([archive], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'yonote-workspace.zip';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage('Workspace ZIP download started.');
    } catch (cause) {
      if (generationRef.current !== generation) return;
      setMessage('');
      setError(cause instanceof Error ? cause.message : 'Unable to export the workspace ZIP.');
    } finally {
      if (generationRef.current === generation) setBusy(null);
    }
  }

  return (
    <section className="bulk-markdown" aria-label="Bulk Markdown transfer">
      {onImport && <input
        ref={inputRef}
        type="file"
        accept=".md,.markdown,.txt"
        multiple
        hidden
        onChange={(event) => void readFiles(event)}
      />}
      <div className="bulk-markdown-actions">
        {onImport && <button
          type="button"
          className="ghost-button compact button-with-icon"
          disabled={controlsDisabled}
          onClick={() => inputRef.current?.click()}
        >
          <AppIcon name="upload" /> Import multiple files
        </button>}
        <button
          type="button"
          className="ghost-button compact button-with-icon"
          disabled={controlsDisabled || (!notes.length && !diagrams)}
          onClick={() => void downloadZip()}
        >
          <AppIcon name="download" /> Export ZIP
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p className="global-error" role="alert">{error}</p>}
      {preview && preview.rejected.length > 0 && (
        <details>
          <summary>Skipped files ({preview.rejected.length})</summary>
          <ul className="bulk-markdown-files">
            {preview.rejected.map(({ fileName, reason }, index) => (
              <li key={index}><strong>{fileName}</strong> · {reason}</li>
            ))}
          </ul>
        </details>
      )}
      {preview && preview.accepted.length > 0 && (
        <details>
          <summary>Files ready to import ({preview.accepted.length})</summary>
          <ul className="bulk-markdown-files">
            {preview.accepted.map(({ fileName }, index) => <li key={index}>{fileName}</li>)}
          </ul>
        </details>
      )}
      {preview && preview.accepted.length > 0 && (
        <div className="bulk-markdown-actions">
          <button
            type="button"
            className="primary-button compact"
            disabled={controlsDisabled}
            onClick={() => void applyImport()}
          >
            Import {preview.accepted.length} {preview.accepted.length === 1 ? 'note' : 'notes'}
          </button>
          <button
            type="button"
            className="ghost-button compact"
            disabled={controlsDisabled}
            onClick={() => {
              setPreview(null);
              setMessage('');
              setError('');
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
