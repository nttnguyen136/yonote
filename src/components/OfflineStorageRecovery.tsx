import { useState } from 'react';
import { OFFLINE_WORKSPACE_STORAGE_KEY } from '../lib/offlineStorage.ts';
import type { OfflineWorkspaceState } from '../lib/offlineStorage.ts';
import { serializeWorkspaceBackup } from '../lib/workspaceBackup.ts';
import type { OfflineStorageFailure } from './useOfflineWorkspace';
import './offline-storage-recovery.css';

function getLegacyCopy(): string | null {
  try {
    return window.localStorage.getItem(OFFLINE_WORKSPACE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function downloadRecoveryFile(contents: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function downloadDraft(state: OfflineWorkspaceState) {
  // Prefer the restore format. An emergency copy remains available even if the
  // draft is over the import limit or contains older records.
  let contents: string;
  try {
    contents = serializeWorkspaceBackup(state);
  } catch {
    contents = JSON.stringify(state);
  }
  downloadRecoveryFile(contents, 'yonote-offline-draft.json');
}

export function OfflineStorageRecovery({
  failure,
  draft,
  onRetry,
  onReload,
}: {
  failure: OfflineStorageFailure;
  draft?: OfflineWorkspaceState;
  onRetry: () => void;
  onReload?: () => void;
}) {
  const [legacy] = useState(getLegacyCopy);

  return (
    <section className="offline-storage-recovery" aria-label="Offline storage recovery">
      <div role="alert">
        <strong>{failure.operation === 'load' ? 'Offline workspace unavailable' : 'Offline changes are not saved'}</strong>
        <p>{failure.message}</p>
      </div>
      <div className="offline-storage-actions">
        {draft && (
          <button type="button" className="ghost-button compact" onClick={() => downloadDraft(draft)}>
            Export current draft
          </button>
        )}
        {legacy !== null && (
          <button type="button" className="ghost-button compact" onClick={() => downloadRecoveryFile(legacy, 'yonote-legacy-workspace.json')}>
            Export legacy copy
          </button>
        )}
        {!failure.conflict && (
          <button type="button" className="ghost-button compact" onClick={onRetry}>
            Retry
          </button>
        )}
        {onReload && (
          <button type="button" className="ghost-button compact" onClick={onReload}>
            Reload saved copy
          </button>
        )}
      </div>
    </section>
  );
}
