import type { OfflineAttachment } from './offlineAttachments.ts';
import type { OfflineWorkspaceState } from './offlineStorage.ts';
import type { Note } from './types.ts';

export const OFFLINE_HISTORY_INTERVAL_MS = 30_000;

export interface OfflineNoteVersion {
  id: string;
  note: Note;
  savedAt: number;
}

export interface OfflineTrashRecord {
  note: Note;
  deletedAt: number;
}

export interface OfflineArchive {
  history: OfflineNoteVersion[];
  trash: OfflineTrashRecord[];
  attachments?: OfflineAttachment[];
}

export interface OfflineSaveOptions {
  checkpointNoteId?: string;
  archive?: OfflineArchive;
  newAttachment?: OfflineAttachment;
}

export function sameArchivedNote(first: Note, second: Note): boolean {
  return first.id === second.id
    && first.title === second.title
    && first.content === second.content
    && first.isPinned === second.isPinned
    && first.version === second.version
    && first.createdAt === second.createdAt
    && first.updatedAt === second.updatedAt;
}

export function restoreNoteVersion(
  workspace: OfflineWorkspaceState,
  version: OfflineNoteVersion,
  now = Date.now(),
): OfflineWorkspaceState {
  if (!workspace.notes.some((note) => note.id === version.note.id)) {
    throw new Error('Restore the note from Trash before restoring an earlier version.');
  }
  return {
    ...workspace,
    notes: workspace.notes.map((note) => note.id === version.note.id ? {
      ...note,
      title: version.note.title,
      content: version.note.content,
      updatedAt: now,
    } : note),
    appView: 'notes',
    selectedId: version.note.id,
  };
}

export function recoverTrashedNote(
  workspace: OfflineWorkspaceState,
  record: OfflineTrashRecord,
): OfflineWorkspaceState {
  if (workspace.notes.some((note) => note.id === record.note.id)) {
    throw new Error('This note is already in the workspace.');
  }
  return {
    ...workspace,
    notes: [record.note, ...workspace.notes],
    appView: 'notes',
    selectedId: record.note.id,
    isViewOnly: false,
  };
}
