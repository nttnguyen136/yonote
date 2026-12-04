import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { MAX_MARKDOWN_FILE_BYTES, MAX_NOTE_TITLE_LENGTH } from '../lib/markdownImport';
import { AppIcon } from './AppIcon';
import './quick-capture.css';

export interface NoteDraft {
  title: string;
  content: string;
}

const TEMPLATES: NoteDraft[] = [
  { title: 'Meeting notes', content: '# Meeting notes\n\n## Agenda\n\n## Decisions\n\n## Follow-up\n\n- [ ] ' },
  { title: 'Project plan', content: '# Project plan\n\n## Goal\n\n## Milestones\n\n- [ ] \n\n## Open questions\n' },
  { title: 'Study notes', content: '# Study notes\n\n## Key ideas\n\n## Questions\n\n- \n\n## Practice\n' },
];

export function QuickCapture({ onSave }: { onSave: (draft: NoteDraft) => Promise<boolean> }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const savingRef = useRef(false);
  const titleId = useId();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [templateIndex, setTemplateIndex] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function openOnShortcut(event: KeyboardEvent) {
      if (event.repeat || event.isComposing || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.code !== 'KeyN') return;
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      event.preventDefault();
      dialog.showModal();
    }

    window.addEventListener('keydown', openOnShortcut);
    return () => window.removeEventListener('keydown', openOnShortcut);
  }, []);

  function reset() {
    setTitle('');
    setContent('');
    setTemplateIndex('');
    setError('');
  }

  function insertTemplate() {
    const template = templateIndex === '' ? undefined : TEMPLATES[Number(templateIndex)];
    if (!template) return;
    setTitle((current) => current.trim() ? current : template.title);
    setContent((current) => current ? `${current}\n\n${template.content}` : template.content);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || (!title.trim() && !content.trim())) return;
    if (new TextEncoder().encode(content).byteLength > MAX_MARKDOWN_FILE_BYTES) {
      setError('Notes are limited to 1 MB of UTF-8 text.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      if (await onSave({ title: title.trim().slice(0, MAX_NOTE_TITLE_LENGTH), content })) {
        dialogRef.current?.close();
      } else {
        setError('Could not create the note. Your draft is still here.');
      }
    } catch {
      setError('Could not create the note. Your draft is still here.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <button
        className="ghost-button compact button-with-icon quick-capture-button"
        type="button"
        aria-keyshortcuts="Alt+Shift+N"
        onClick={() => dialogRef.current?.showModal()}
      >
        <AppIcon name="file" />Quick capture
      </button>
      <dialog
        className="quick-capture-dialog"
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={reset}
        onCancel={(event) => { if (savingRef.current) event.preventDefault(); }}
        onClick={(event) => {
          if (event.target === dialogRef.current && !savingRef.current) dialogRef.current.close();
        }}
      >
        <form onSubmit={(event) => void save(event)} aria-busy={saving}>
          <header className="quick-capture-heading">
            <h2 id={titleId}>Quick capture</h2>
            <button className="ghost-button compact" type="button" aria-label="Close quick capture" title="Close" disabled={saving} onClick={() => dialogRef.current?.close()}>×</button>
          </header>
          <fieldset disabled={saving}>
            <label>Title <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MAX_NOTE_TITLE_LENGTH} /></label>
            <label>Markdown <textarea rows={7} value={content} onChange={(event) => setContent(event.target.value)} /></label>
            <div className="quick-capture-template">
              <label>Template
                <select value={templateIndex} onChange={(event) => setTemplateIndex(event.target.value)}>
                  <option value="">Choose a template</option>
                  {TEMPLATES.map((template, index) => <option key={template.title} value={index}>{template.title}</option>)}
                </select>
              </label>
              <button className="ghost-button" type="button" disabled={!templateIndex} onClick={insertTemplate}>Insert template</button>
            </div>
            {error && <p role="alert">{error}</p>}
            <div className="quick-capture-actions">
              <button className="ghost-button" type="button" onClick={() => dialogRef.current?.close()}>Cancel</button>
              <button className="primary-button" type="submit" disabled={!title.trim() && !content.trim()}>Create note</button>
            </div>
          </fieldset>
        </form>
      </dialog>
    </>
  );
}
