import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import './note-export.css';

export function NoteExportControls({ article, content, theme, title }: {
  article: RefObject<HTMLElement | null>;
  content: string;
  theme: 'light' | 'dark';
  title: string;
}) {
  const active = useRef<AbortController | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    setBusy(false);
    setError('');
    return () => {
      active.current?.abort();
      active.current = null;
      frame.current?.remove();
      frame.current = null;
    };
  }, [content, theme, title]);

  async function exportNote(format: 'html' | 'print') {
    if (active.current || !article.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const source = article.current;
    const name = title.trim() || 'Untitled note';
    active.current = controller;
    setBusy(true);
    setError('');

    try {
      const { createNoteDocument } = await import('./noteDocument');
      signal.throwIfAborted();
      const html = await createNoteDocument(source, name, signal);
      signal.throwIfAborted();
      if (format === 'html') {
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').slice(0, 120)}.html`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return;
      }

      frame.current?.remove();
      const preview = document.createElement('iframe');
      preview.className = 'note-print-frame';
      preview.title = 'Print note';
      preview.tabIndex = -1;
      preview.setAttribute('aria-hidden', 'true');
      preview.setAttribute('sandbox', 'allow-same-origin allow-modals');
      const loaded = new Promise<void>((resolve, reject) => {
        preview.addEventListener('load', () => resolve(), { once: true });
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      preview.srcdoc = html;
      frame.current = preview;
      document.body.append(preview);
      await loaded;
      signal.throwIfAborted();
      const printWindow = preview.contentWindow;
      if (!printWindow) throw new Error('Print preview could not be opened.');
      printWindow.addEventListener('afterprint', () => {
        preview.remove();
        if (frame.current === preview) frame.current = null;
      }, { once: true });
      printWindow.focus();
      printWindow.print();
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'The note could not be exported.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div className="note-export-actions" role="group" aria-label="Document export">
      <button type="button" className="ghost-button" disabled={busy} onClick={() => void exportNote('html')}>Download HTML</button>
      <button type="button" className="ghost-button" disabled={busy} onClick={() => void exportNote('print')}>Print / Save as PDF</button>
      {(busy || error) && <span role="status">{busy ? 'Preparing document…' : error}</span>}
    </div>
  );
}
