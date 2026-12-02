import { useState } from 'react';
import { exportDraft } from '../lib/download';
import type { DraftFile } from '../lib/download';

interface Props {
  files: DraftFile[];
  cloud?: boolean;
  retry?: () => void;
  leave: () => void;
  login?: () => void;
}

export function DraftRecovery({ files, cloud, retry, leave, login }: Props) {
  const [exports, setExports] = useState<Record<string, DraftFile>>({});
  const allExported = files.every(file => exports[file.id]?.content === file.content && exports[file.id]?.name === file.name);
  function proceed(action: () => void) {
    if (allExported || window.confirm('Discard drafts that have not been exported?')) action();
  }
  return <section className="draft-recovery" aria-label="Recover drafts">
    <strong role="alert">{cloud ? 'Session expired' : 'Couldn’t save in this browser.'}</strong>
    <p>{cloud ? (files.length ? `${files.length} unsaved ${files.length === 1 ? 'draft' : 'drafts'}. Export before opening another session.` : 'Enter your access key to reopen your cloud notes.') : 'Your changes are still open. Retry saving or export a copy.'}</p>
    <div className="recovery-actions">
      {retry && <button className="primary-button" onClick={retry}>Retry</button>}
      {files.map(file => <button className="ghost-button" key={file.id} onClick={() => {
        exportDraft(file);
        setExports(current => ({ ...current, [file.id]: file }));
      }}>{file.name.endsWith('.md') ? 'Export Markdown' : 'Export source'}{files.length > 1 ? ' · ' + file.name : ''}</button>)}
      {login && <button className="primary-button" onClick={() => proceed(login)}>Enter access key again</button>}
      {cloud ? <button className="ghost-button" onClick={() => proceed(leave)}>Back to storage choices</button>
        : allExported && <button className="ghost-button" onClick={leave}>Exit with previous saved version</button>}
    </div>
  </section>;
}
