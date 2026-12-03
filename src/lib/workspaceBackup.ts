import { sameArchivedNote } from './offlineArchive.ts';
import type { OfflineArchive } from './offlineArchive.ts';
import { MAX_ATTACHMENT_BYTES } from './offlineAttachments.ts';
import type { OfflineAttachment } from './offlineAttachments.ts';
import type { OfflineWorkspaceState } from './offlineStorage.ts';
import type { Note } from './types.ts';

const BACKUP_FORMAT = 'yonote-offline-workspace';
const BACKUP_KEYS = ['format', 'version', 'exportedAt', 'workspace'];
const ARCHIVE_KEYS = ['history', 'trash'];
const ATTACHMENT_KEYS = ['id', 'name', 'type', 'createdAt'];
const ATTACHMENT_ID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/;
const MAX_DATE_TIMESTAMP = 8_640_000_000_000_000;
export const MAX_WORKSPACE_BACKUP_BYTES = 64 * 1024 * 1024;

type Version2Archive = Pick<OfflineArchive, 'history' | 'trash'>;
type AttachmentMetadata = Omit<OfflineAttachment, 'bytes'>;

interface WorkspaceBackupBase {
  format: typeof BACKUP_FORMAT;
  exportedAt: number;
  workspace: OfflineWorkspaceState;
}

export type WorkspaceBackup = WorkspaceBackupBase & (
  | { version: 1; archive?: never }
  | { version: 2; archive: Version2Archive }
  | { version: 3; archive: Version2Archive & { attachments: OfflineAttachment[] } }
);

type WorkspaceBackupErrorCode = 'invalid' | 'too-large' | 'unsupported-version';

export class WorkspaceBackupError extends Error {
  readonly code: WorkspaceBackupErrorCode;

  constructor(code: WorkspaceBackupErrorCode, message: string) {
    super(message);
    this.name = 'WorkspaceBackupError';
    this.code = code;
  }
}

export interface WorkspaceRestoreConflict {
  id: string;
  currentTitle: string;
  backupTitle: string;
}

export interface WorkspaceRestorePlan {
  additions: Note[];
  unchangedIds: string[];
  conflicts: WorkspaceRestoreConflict[];
  additiveState: OfflineWorkspaceState;
  replacementState: OfflineWorkspaceState;
  archive?: OfflineArchive;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(record).length === keys.length && keys.every((key) => Object.hasOwn(record, key));
}

function isArchiveFieldNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isDateTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Math.abs(value) <= MAX_DATE_TIMESTAMP;
}

function isBackupNote(value: unknown): value is Note {
  return (
    isRecord(value) &&
    hasKeys(value, ['id', 'title', 'content', 'isPinned', 'version', 'createdAt', 'updatedAt']) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.title === 'string' &&
    typeof value.content === 'string' &&
    typeof value.isPinned === 'boolean' &&
    isFiniteNumber(value.version) &&
    isDateTimestamp(value.createdAt) &&
    isDateTimestamp(value.updatedAt)
  );
}

function isBackupWorkspace(value: unknown): value is OfflineWorkspaceState {
  if (
    !isRecord(value) ||
    !hasKeys(value, ['isActive', 'appView', 'notes', 'selectedId', 'isViewOnly', 'liveUmlSource', 'liveMermaidSource']) ||
    typeof value.isActive !== 'boolean' ||
    (value.appView !== 'notes' && value.appView !== 'uml') ||
    !Array.isArray(value.notes) ||
    typeof value.isViewOnly !== 'boolean' ||
    typeof value.liveUmlSource !== 'string' ||
    typeof value.liveMermaidSource !== 'string'
  ) {
    return false;
  }

  const ids = new Set<string>();
  for (const note of value.notes) {
    if (!isBackupNote(note) || ids.has(note.id)) return false;
    ids.add(note.id);
  }
  return value.selectedId === null || (typeof value.selectedId === 'string' && ids.has(value.selectedId));
}

function hasArchiveRecords(
  value: unknown,
  notes: readonly Note[],
  hasAttachments: boolean,
): value is Version2Archive & { attachments?: unknown } {
  if (
    !isRecord(value) ||
    !hasKeys(value, hasAttachments ? [...ARCHIVE_KEYS, 'attachments'] : ARCHIVE_KEYS) ||
    !Array.isArray(value.history) ||
    !Array.isArray(value.trash)
  ) {
    return false;
  }

  const versionIds = new Set<string>();
  for (const version of value.history) {
    if (
      !isRecord(version) ||
      !hasKeys(version, ['id', 'note', 'savedAt']) ||
      typeof version.id !== 'string' ||
      version.id.trim().length === 0 ||
      versionIds.has(version.id) ||
      !isBackupNote(version.note) ||
      !isDateTimestamp(version.savedAt)
    ) {
      return false;
    }
    versionIds.add(version.id);
  }

  const occupiedNoteIds = new Set(notes.map((note) => note.id));
  for (const record of value.trash) {
    if (
      !isRecord(record) ||
      !hasKeys(record, ['note', 'deletedAt']) ||
      !isBackupNote(record.note) ||
      occupiedNoteIds.has(record.note.id) ||
      !isDateTimestamp(record.deletedAt)
    ) {
      return false;
    }
    occupiedNoteIds.add(record.note.id);
  }
  return true;
}

function hasAttachmentMetadata(value: Record<string, unknown>): value is Record<string, unknown> & AttachmentMetadata {
  return (
    typeof value.id === 'string' &&
    ATTACHMENT_ID.test(value.id) &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    value.name.length <= 200 &&
    !/[\\/\p{Cc}]/u.test(value.name) &&
    typeof value.type === 'string' &&
    value.type.length > 0 &&
    !/[^ -~]/.test(value.type) &&
    isDateTimestamp(value.createdAt)
  );
}

function isAttachmentByteLength(size: number): boolean {
  return size > 0 && size <= MAX_ATTACHMENT_BYTES;
}

function invalidAttachments(): WorkspaceBackupError {
  return new WorkspaceBackupError('invalid', 'The backup contains invalid attachment records.');
}

function encodeAttachments(attachments: OfflineAttachment[]): Array<AttachmentMetadata & { base64: string }> {
  const ids = new Set<string>();
  let byteBudget = 0;

  for (const attachment of attachments) {
    if (
      !isRecord(attachment) ||
      !hasKeys(attachment, [...ATTACHMENT_KEYS, 'bytes']) ||
      !hasAttachmentMetadata(attachment) ||
      ids.has(attachment.id) ||
      !(attachment.bytes instanceof Uint8Array) ||
      !isAttachmentByteLength(attachment.bytes.byteLength)
    ) {
      throw invalidAttachments();
    }
    ids.add(attachment.id);
    byteBudget += 4 * Math.ceil(attachment.bytes.byteLength / 3);
  }
  if (byteBudget > MAX_WORKSPACE_BACKUP_BYTES) throw oversizedBackup();

  return attachments.map(({ bytes, ...metadata }) => {
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return { ...metadata, base64: btoa(binary) };
  });
}

function decodeAttachments(value: unknown): OfflineAttachment[] {
  if (!Array.isArray(value)) throw invalidAttachments();
  const ids = new Set<string>();
  const attachments: OfflineAttachment[] = [];

  for (const attachment of value) {
    if (
      !isRecord(attachment) ||
      !hasKeys(attachment, [...ATTACHMENT_KEYS, 'base64']) ||
      !hasAttachmentMetadata(attachment) ||
      ids.has(attachment.id) ||
      typeof attachment.base64 !== 'string'
    ) {
      throw invalidAttachments();
    }

    const { id, name, type, createdAt, base64 } = attachment;
    const padding = base64.endsWith('==') ? 2 : Number(base64.endsWith('='));
    const size = (base64.length / 4) * 3 - padding;
    if (base64.length % 4 !== 0 || !isAttachmentByteLength(size) || /[^a-z\d+/=]/i.test(base64)) {
      throw invalidAttachments();
    }

    let binary: string;
    try {
      binary = atob(base64);
    } catch {
      throw invalidAttachments();
    }
    if (binary.length !== size) throw invalidAttachments();

    const bytes = new Uint8Array(size);
    for (let offset = 0; offset < size; offset += 1) {
      bytes[offset] = binary.charCodeAt(offset);
    }
    attachments.push({ id, name, type, createdAt, bytes });
    ids.add(id);
  }
  return attachments;
}

function oversizedBackup(): WorkspaceBackupError {
  return new WorkspaceBackupError('too-large', 'Workspace backup exceeds the 64 MiB size limit.');
}

function checkSize(source: string): void {
  if (
    source.length > MAX_WORKSPACE_BACKUP_BYTES ||
    new TextEncoder().encode(source).byteLength > MAX_WORKSPACE_BACKUP_BYTES
  ) {
    throw oversizedBackup();
  }
}

export function serializeWorkspaceBackup(
  workspace: OfflineWorkspaceState,
  exportedAt = Date.now(),
  archive?: OfflineArchive,
): string {
  if (!isDateTimestamp(exportedAt) || !isBackupWorkspace(workspace)) {
    throw new WorkspaceBackupError('invalid', 'Current workspace cannot be exported.');
  }
  const attachments = archive?.attachments;
  if (archive && !hasArchiveRecords(archive, workspace.notes, attachments !== undefined)) {
    throw new WorkspaceBackupError('invalid', 'Current note history or Trash cannot be exported.');
  }
  if (attachments !== undefined && !Array.isArray(attachments)) throw invalidAttachments();
  const base: WorkspaceBackupBase = {
    format: BACKUP_FORMAT,
    exportedAt,
    workspace,
  };
  const backup = attachments
    ? { ...base, version: 3, archive: { ...archive, attachments: encodeAttachments(attachments) } }
    : archive
      ? { ...base, version: 2, archive }
      : { ...base, version: 1 };
  const source = JSON.stringify(backup);
  checkSize(source);
  return source;
}

export function parseWorkspaceBackup(source: string): WorkspaceBackup {
  checkSize(source);

  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new WorkspaceBackupError('invalid', 'Workspace backup is not valid JSON.');
  }

  if (!isRecord(value) || value.format !== BACKUP_FORMAT || !isArchiveFieldNumber(value.version)) {
    throw new WorkspaceBackupError('invalid', 'Choose a YONOTE workspace backup.');
  }
  if (value.version !== 1 && value.version !== 2 && value.version !== 3) {
    throw new WorkspaceBackupError('unsupported-version', 'This version of YONOTE cannot restore the backup format.');
  }
  if (
    !hasKeys(value, value.version === 1 ? BACKUP_KEYS : [...BACKUP_KEYS, 'archive']) ||
    !isDateTimestamp(value.exportedAt) ||
    !isBackupWorkspace(value.workspace)
  ) {
    throw new WorkspaceBackupError('invalid', 'The workspace backup contains invalid or unsupported records.');
  }

  const base: WorkspaceBackupBase = {
    format: BACKUP_FORMAT,
    exportedAt: value.exportedAt,
    workspace: value.workspace,
  };
  if (value.version === 1) return { ...base, version: 1 };
  if (!hasArchiveRecords(value.archive, value.workspace.notes, value.version === 3)) {
    throw new WorkspaceBackupError('invalid', 'The backup contains invalid note history or Trash records.');
  }
  const { history, trash } = value.archive;
  if (value.version === 2) return { ...base, version: 2, archive: { history, trash } };
  return {
    ...base,
    version: 3,
    archive: { history, trash, attachments: decodeAttachments(value.archive.attachments) },
  };
}

export function planWorkspaceRestore(
  current: OfflineWorkspaceState,
  backup: WorkspaceBackup,
): WorkspaceRestorePlan {
  const currentNotes = new Map(current.notes.map((note) => [note.id, note]));
  const additions: Note[] = [];
  const unchangedIds: string[] = [];
  const conflicts: WorkspaceRestoreConflict[] = [];

  for (const note of backup.workspace.notes) {
    const existing = currentNotes.get(note.id);
    if (!existing) {
      additions.push(note);
    } else if (sameArchivedNote(existing, note)) {
      unchangedIds.push(note.id);
    } else {
      conflicts.push({ id: note.id, currentTitle: existing.title, backupTitle: note.title });
    }
  }

  return {
    additions,
    unchangedIds,
    conflicts,
    archive: backup.archive,
    additiveState: { ...current, notes: [...current.notes, ...additions] },
    replacementState: { ...backup.workspace, isActive: current.isActive },
  };
}
