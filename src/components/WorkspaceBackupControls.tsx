import { useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { OfflineArchive } from '../lib/offlineArchive.ts';
import type { OfflineWorkspaceState } from '../lib/offlineStorage.ts';
import {
  MAX_WORKSPACE_BACKUP_BYTES,
  parseWorkspaceBackup,
  planWorkspaceRestore,
  serializeWorkspaceBackup,
} from '../lib/workspaceBackup.ts';
import type { WorkspaceRestorePlan } from '../lib/workspaceBackup.ts';
import './workspace-backup.css';

interface RestorePreview {
  expected: OfflineWorkspaceState;
  plan: WorkspaceRestorePlan;
}

export function downloadWorkspaceBackup(workspace: OfflineWorkspaceState, archive?: OfflineArchive): void {
  const content = serializeWorkspaceBackup(workspace, undefined, archive);
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `yonote-workspace-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'The workspace backup could not be processed.';
}

export function WorkspaceBackupControls({ getCurrentState, readArchive, onRestore }: {
  getCurrentState: () => OfflineWorkspaceState;
  readArchive?: () => Promise<OfflineArchive>;
  onRestore: (expected: OfflineWorkspaceState, next: OfflineWorkspaceState, archive?: OfflineArchive) => Promise<void>;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pendingRef = useRef(false);
  const titleId = useId();
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function download() {
    if (pendingRef.current) return;
    setFeedback('');
    pendingRef.current = true;
    setPending(true);
    try {
      const current = getCurrentState();
      const archive = await readArchive?.();
      if (getCurrentState() !== current) {
        throw new Error('The workspace changed. Back up again to include the latest edits.');
      }
      downloadWorkspaceBackup(current, archive);
    } catch (error) {
      setFeedback(describeError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || pendingRef.current) return;
    setFeedback('');

    pendingRef.current = true;
    setPending(true);
    try {
      if (file.size > MAX_WORKSPACE_BACKUP_BYTES) throw new Error('Workspace backup exceeds the 64 MiB size limit.');
      const backup = parseWorkspaceBackup(await file.text());
      if (!dialog.current?.isConnected) return;
      const expected = getCurrentState();
      setPreview({ expected, plan: planWorkspaceRestore(expected, backup) });
      dialog.current.showModal();
    } catch (error) {
      setFeedback(describeError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function restore(replace: boolean) {
    if (!preview || pendingRef.current) return;
    if (replace && !window.confirm('Replace your current notes, diagrams, and workspace settings with this backup?')) return;

    pendingRef.current = true;
    setPending(true);
    setFeedback('');
    try {
      const state = replace ? preview.plan.replacementState : preview.plan.additiveState;
      await onRestore(preview.expected, state, preview.plan.archive);
      dialog.current?.close();
      setFeedback(replace ? 'Workspace restored.' : 'Backup merged.');
    } catch (error) {
      setFeedback(describeError(error));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <section className="backup-controls" aria-label="Workspace backup">
      <div className="backup-actions">
        <button className="ghost-button compact" type="button" disabled={pending} onClick={() => void download()}>Back up</button>
        <button className="ghost-button compact" type="button" disabled={pending} onClick={() => picker.current?.click()}>Restore backup</button>
      </div>
      <input className="visually-hidden" ref={picker} type="file" accept=".json,application/json" tabIndex={-1} aria-label="Choose a workspace backup" onChange={(event) => void pick(event)} />
      {feedback && <p role="status">{feedback}</p>}
      <dialog
        className="backup-dialog"
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setPreview(null)}
        onCancel={(event) => { if (pendingRef.current) event.preventDefault(); }}
      >
        <h2 id={titleId}>Restore workspace</h2>
        {preview && (
          <>
            <p>{preview.plan.additions.length} new · {preview.plan.unchangedIds.length} unchanged · {preview.plan.conflicts.length} conflicts</p>
            {preview.plan.archive && (
              <p>
                {preview.plan.archive.history.length} versions · {preview.plan.archive.trash.length} in Trash
                {preview.plan.archive.attachments && ` · ${preview.plan.archive.attachments.length} attachments`}
              </p>
            )}
            {preview.plan.conflicts.length > 0 && (
              <ul className="backup-conflicts">
                {preview.plan.conflicts.map((item) => <li key={item.id}>{item.backupTitle} conflicts with {item.currentTitle}</li>)}
              </ul>
            )}
            <p>Merge to add new notes and keep your current diagram drafts. Download a backup before choosing to replace the workspace.</p>
            {feedback && <p role="alert">{feedback}</p>}
            <div className="backup-actions">
              <button className="ghost-button" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
              <button className="ghost-button" type="button" disabled={pending} onClick={() => void download()}>Download current backup</button>
              <button className="ghost-button" type="button" disabled={pending} onClick={() => void restore(true)}>Replace workspace</button>
              <button className="primary-button" type="button" disabled={pending || !hasMergeChanges(preview.plan)} onClick={() => void restore(false)}>Merge backup</button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}

function hasMergeChanges(plan: WorkspaceRestorePlan): boolean {
  return plan.additions.length > 0
    || Boolean(plan.archive?.history.length || plan.archive?.trash.length || plan.archive?.attachments?.length);
}
