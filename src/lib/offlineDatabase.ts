import {
  createDefaultOfflineWorkspaceState,
  OFFLINE_WORKSPACE_STORAGE_KEY,
} from './offlineStorage.ts';
import type { OfflineWorkspaceState } from './offlineStorage.ts';
import { OFFLINE_HISTORY_INTERVAL_MS, sameArchivedNote } from './offlineArchive.ts';
import type { OfflineArchive, OfflineNoteVersion, OfflineSaveOptions, OfflineTrashRecord } from './offlineArchive.ts';
import type { OfflineAttachment } from './offlineAttachments.ts';
import type { Note } from './types.ts';

const DATABASE_NAME = 'yonote-offline-workspace';
const WORKSPACE_KEY = 'current';

export interface OfflineSnapshot {
  state: OfflineWorkspaceState;
  revision: number;
}

interface WorkspaceRecord extends Omit<OfflineWorkspaceState, 'notes'> {
  noteIds: string[];
  revision: number;
}

export class OfflineStorageConflict extends Error {
  constructor() {
    super('This workspace changed in another tab. Export your draft or reload the latest saved version.');
    this.name = 'OfflineStorageConflict';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNote(value: unknown): value is Note {
  return isRecord(value)
    && typeof value.id === 'string' && Boolean(value.id.trim())
    && typeof value.title === 'string' && typeof value.content === 'string'
    && typeof value.isPinned === 'boolean'
    && typeof value.version === 'number' && Number.isFinite(value.version)
    && typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
    && typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt);
}

export function parseLegacyOfflineWorkspace(raw: string): OfflineWorkspaceState {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('The legacy workspace could not be read. Its original contents are still available for recovery.');
  }
  if (!isRecord(value) || !Array.isArray(value.notes) || !value.notes.every(isNote)) {
    throw new Error('The legacy workspace contains invalid note data. Its original contents are still available for recovery.');
  }

  const notes = value.notes;
  const ids = new Set(notes.map((note) => note.id));
  if (ids.size !== notes.length
    || (value.selectedId !== null && (typeof value.selectedId !== 'string' || !ids.has(value.selectedId)))
    || typeof value.isActive !== 'boolean' || typeof value.isViewOnly !== 'boolean'
    || (value.appView !== 'notes' && value.appView !== 'uml')
    || typeof value.liveUmlSource !== 'string' || typeof value.liveMermaidSource !== 'string') {
    throw new Error('The legacy workspace settings could not be verified. Its original contents are still available for recovery.');
  }

  return {
    notes,
    selectedId: value.selectedId,
    isActive: value.isActive,
    isViewOnly: value.isViewOnly,
    appView: value.appView,
    liveUmlSource: value.liveUmlSource,
    liveMermaidSource: value.liveMermaidSource,
  };
}

function readRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('The storage transaction was interrupted.'));
  });
  void done.catch(() => undefined);
  return done;
}

async function abortTransaction(transaction: IDBTransaction, done: Promise<void>): Promise<void> {
  try {
    transaction.abort();
  } catch {
    // An IndexedDB request can have already aborted the transaction.
  }
  await done.catch(() => undefined);
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, 3);
    let blocked = false;
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        request.result.createObjectStore('workspace');
        request.result.createObjectStore('notes', { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        const history = request.result.createObjectStore('history', { keyPath: 'id' });
        history.createIndex('note', 'note.id');
        history.createIndex('note-time', ['note.id', 'savedAt']);
        request.result.createObjectStore('trash', { keyPath: 'note.id' });
      }
      if (oldVersion < 3) {
        request.result.createObjectStore('attachments', { keyPath: 'id' });
      }
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other YONOTE tabs and retry opening Private Offline Mode.'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (blocked) database.close();
      else resolve(database);
    };
  });
}

function makeRecord(state: OfflineWorkspaceState, revision: number): WorkspaceRecord {
  const { notes, ...settings } = state;
  return { ...settings, noteIds: notes.map((note) => note.id), revision };
}

async function addOfflineAttachment(store: IDBObjectStore, incoming: OfflineAttachment) {
  const existing: OfflineAttachment | undefined = await readRequest(store.get(incoming.id));
  if (!existing) {
    store.add(incoming);
    return;
  }

  if (existing.name !== incoming.name || existing.type !== incoming.type || existing.createdAt !== incoming.createdAt
    || existing.bytes.length !== incoming.bytes.length
    || !existing.bytes.every((byte, index) => byte === incoming.bytes[index])) {
    throw new Error('An attachment uses the same ID as a different file. The workspace was left intact.');
  }
}

async function readSnapshot(transaction: IDBTransaction, record: WorkspaceRecord): Promise<OfflineSnapshot> {
  const { noteIds, revision, ...settings } = record;
  const saved: Note[] = await readRequest(transaction.objectStore('notes').getAll());
  const byId = new Map(saved.map((note) => [note.id, note]));
  const notes = noteIds.map((id) => {
    const note = byId.get(id);
    if (!isNote(note)) throw new Error('An offline note is missing or invalid. The saved workspace was left intact.');
    return note;
  });
  if (new Set(noteIds).size !== saved.length || notes.length !== saved.length) {
    throw new Error('The offline workspace index is inconsistent. The saved workspace was left intact.');
  }
  return { state: { ...settings, notes }, revision };
}

async function checkpointNoteVersion(history: IDBObjectStore, note: Note, now: number, force: boolean) {
  if (!force) {
    const interval = IDBKeyRange.bound([note.id, now - OFFLINE_HISTORY_INTERVAL_MS], [note.id, Number.MAX_VALUE]);
    const recent = await readRequest(history.index('note-time').openKeyCursor(interval));
    if (recent) return;
  }
  history.add({ id: crypto.randomUUID(), note, savedAt: now } satisfies OfflineNoteVersion);
}

async function preserveArchiveVariant(history: IDBObjectStore, note: Note, savedAt: number) {
  const versions: OfflineNoteVersion[] = await readRequest(history.index('note').getAll(note.id));
  const alreadyImported = versions.some((item) => item.savedAt === savedAt && sameArchivedNote(item.note, note));
  if (!alreadyImported) history.add({ id: crypto.randomUUID(), note, savedAt } satisfies OfflineNoteVersion);
}

async function mergeArchive(transaction: IDBTransaction, archive: OfflineArchive, activeNotes: Map<string, Note>) {
  const history = transaction.objectStore('history');
  const trash = transaction.objectStore('trash');

  for (const incoming of archive.history) {
    const existing: OfflineNoteVersion | undefined = await readRequest(history.get(incoming.id));
    if (!existing) {
      history.add(incoming);
    } else if (incoming.savedAt !== existing.savedAt || !sameArchivedNote(incoming.note, existing.note)) {
      await preserveArchiveVariant(history, incoming.note, incoming.savedAt);
    }
  }

  for (const incoming of archive.trash) {
    const existing = activeNotes.get(incoming.note.id)
      ?? (await readRequest<OfflineTrashRecord | undefined>(trash.get(incoming.note.id)))?.note;
    if (!existing) {
      trash.add(incoming);
    } else if (!sameArchivedNote(incoming.note, existing)) {
      await preserveArchiveVariant(history, incoming.note, incoming.deletedAt);
    }
  }

  const attachments = transaction.objectStore('attachments');
  for (const attachment of archive.attachments ?? []) await addOfflineAttachment(attachments, attachment);
}

export async function openOfflineWorkspace(
  factory: IDBFactory = window.indexedDB,
  legacy?: Pick<Storage, 'getItem'>,
) {
  const database = await openDatabase(factory);

  async function load(): Promise<OfflineSnapshot> {
    const transaction = database.transaction(['workspace', 'notes'], 'readwrite');
    const done = transactionDone(transaction);
    const workspace = transaction.objectStore('workspace');
    try {
      let record: WorkspaceRecord | undefined = await readRequest(workspace.get(WORKSPACE_KEY));
      if (!record) {
        const raw = (legacy ?? window.localStorage).getItem(OFFLINE_WORKSPACE_STORAGE_KEY);
        const state = raw === null ? createDefaultOfflineWorkspaceState() : parseLegacyOfflineWorkspace(raw);
        for (const note of state.notes) transaction.objectStore('notes').add(note);
        record = makeRecord(state, 0);
        workspace.add(record, WORKSPACE_KEY);
        const savedRecord: WorkspaceRecord = await readRequest(workspace.get(WORKSPACE_KEY));
        const snapshot = await readSnapshot(transaction, savedRecord);
        if (JSON.stringify(savedRecord) !== JSON.stringify(record)
          || JSON.stringify(snapshot.state.notes) !== JSON.stringify(state.notes)) {
          throw new Error('The IndexedDB migration did not match the legacy workspace.');
        }
        await done;
        return snapshot;
      }

      const snapshot = await readSnapshot(transaction, record);
      await done;
      return snapshot;
    } catch (error) {
      await abortTransaction(transaction, done);
      throw error;
    }
  }

  async function save(base: OfflineSnapshot, state: OfflineWorkspaceState, options: OfflineSaveOptions = {}): Promise<OfflineSnapshot> {
    const transaction = database.transaction(['workspace', 'notes', 'history', 'trash', 'attachments'], 'readwrite');
    const done = transactionDone(transaction);
    const workspace = transaction.objectStore('workspace');
    try {
      const current: WorkspaceRecord | undefined = await readRequest(workspace.get(WORKSPACE_KEY));
      if (current?.revision !== base.revision) throw new OfflineStorageConflict();

      const notes = transaction.objectStore('notes');
      const history = transaction.objectStore('history');
      const trash = transaction.objectStore('trash');
      const now = Date.now();
      const previous = new Map(base.state.notes.map((note) => [note.id, note]));
      for (const note of state.notes) {
        const before = previous.get(note.id);
        if (before !== note) {
          if (!before) {
            const trashed = await readRequest<OfflineTrashRecord | undefined>(trash.get(note.id));
            if (trashed && !sameArchivedNote(trashed.note, note)) {
              await preserveArchiveVariant(history, trashed.note, trashed.deletedAt);
            }
            trash.delete(note.id);
          }
          else if (before.title !== note.title || before.content !== note.content) {
            await checkpointNoteVersion(history, before, now, options.checkpointNoteId === note.id || Boolean(options.archive));
          }
          notes.put(note);
        }
        previous.delete(note.id);
      }
      for (const [id, note] of previous) {
        trash.put({ note, deletedAt: now } satisfies OfflineTrashRecord);
        notes.delete(id);
      }
      if (options.newAttachment) await addOfflineAttachment(transaction.objectStore('attachments'), options.newAttachment);
      if (options.archive) await mergeArchive(transaction, options.archive, new Map(state.notes.map((note) => [note.id, note])));
      const revision = base.revision + 1;
      workspace.put(makeRecord(state, revision), WORKSPACE_KEY);
      await done;
      return { state, revision };
    } catch (error) {
      await abortTransaction(transaction, done);
      throw error;
    }
  }

  async function removeTrashedNotes(base: OfflineSnapshot, records: readonly OfflineTrashRecord[]): Promise<OfflineSnapshot> {
    if (records.length === 0) return base;
    const transaction = database.transaction(['workspace', 'trash', 'history'], 'readwrite');
    const done = transactionDone(transaction);
    const workspace = transaction.objectStore('workspace');
    const trash = transaction.objectStore('trash');
    const history = transaction.objectStore('history');
    try {
      const current: WorkspaceRecord | undefined = await readRequest(workspace.get(WORKSPACE_KEY));
      if (!current || current.revision !== base.revision) throw new OfflineStorageConflict();

      const ids = new Set<string>();
      for (const record of records) {
        const id = record.note.id;
        if (ids.has(id) || current.noteIds.includes(id)) throw new OfflineStorageConflict();
        ids.add(id);
        const stored: OfflineTrashRecord | undefined = await readRequest(trash.get(id));
        if (!stored || stored.deletedAt !== record.deletedAt || !sameArchivedNote(stored.note, record.note)) {
          throw new OfflineStorageConflict();
        }
      }

      for (const id of ids) {
        trash.delete(id);
        const versions: OfflineNoteVersion[] = await readRequest(history.index('note').getAll(id));
        for (const version of versions) history.delete(version.id);
      }
      const updated = { ...current, revision: current.revision + 1 };
      workspace.put(updated, WORKSPACE_KEY);
      await done;
      return { state: base.state, revision: updated.revision };
    } catch (error) {
      await abortTransaction(transaction, done);
      throw error;
    }
  }

  async function deleteTrashedNote(base: OfflineSnapshot, record: OfflineTrashRecord): Promise<OfflineSnapshot> {
    return removeTrashedNotes(base, [record]);
  }

  async function emptyTrash(base: OfflineSnapshot, records: readonly OfflineTrashRecord[]): Promise<OfflineSnapshot> {
    return removeTrashedNotes(base, records);
  }

  async function listHistory(noteId: string): Promise<OfflineNoteVersion[]> {
    const transaction = database.transaction('history', 'readonly');
    const done = transactionDone(transaction);
    const records: OfflineNoteVersion[] = await readRequest(transaction.objectStore('history').index('note').getAll(noteId));
    await done;
    return records.sort((a, b) => b.savedAt - a.savedAt);
  }

  async function listTrash(): Promise<OfflineTrashRecord[]> {
    const transaction = database.transaction('trash', 'readonly');
    const done = transactionDone(transaction);
    const records: OfflineTrashRecord[] = await readRequest(transaction.objectStore('trash').getAll());
    await done;
    return records.sort((a, b) => b.deletedAt - a.deletedAt);
  }

  async function readArchive(expectedRevision?: number): Promise<OfflineArchive> {
    const transaction = database.transaction(['workspace', 'history', 'trash', 'attachments'], 'readonly');
    const done = transactionDone(transaction);
    const [record, history, trash, attachments] = await Promise.all([
      readRequest<WorkspaceRecord | undefined>(transaction.objectStore('workspace').get(WORKSPACE_KEY)),
      readRequest<OfflineNoteVersion[]>(transaction.objectStore('history').getAll()),
      readRequest<OfflineTrashRecord[]>(transaction.objectStore('trash').getAll()),
      readRequest<OfflineAttachment[]>(transaction.objectStore('attachments').getAll()),
    ]);
    await done;
    if (expectedRevision !== undefined && record?.revision !== expectedRevision) throw new OfflineStorageConflict();
    return { history, trash, attachments };
  }

  async function readAttachment(id: string): Promise<OfflineAttachment | undefined> {
    const transaction = database.transaction('attachments', 'readonly');
    const done = transactionDone(transaction);
    const attachment = await readRequest<OfflineAttachment | undefined>(transaction.objectStore('attachments').get(id));
    await done;
    return attachment;
  }

  try {
    const snapshot = await load();
    return { snapshot, load, save, listHistory, listTrash, readArchive, readAttachment, deleteTrashedNote, emptyTrash, close: () => database.close() };
  } catch (error) {
    database.close();
    throw error;
  }
}

export type OfflineDatabase = Awaited<ReturnType<typeof openOfflineWorkspace>>;
