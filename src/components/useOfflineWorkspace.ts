import { useCallback, useEffect, useRef, useState } from 'react';
import type { OfflineSaveOptions, OfflineTrashRecord } from '../lib/offlineArchive.ts';
import { OfflineStorageConflict, openOfflineWorkspace } from '../lib/offlineDatabase.ts';
import type { OfflineDatabase, OfflineSnapshot } from '../lib/offlineDatabase.ts';
import type { OfflineWorkspaceState } from '../lib/offlineStorage.ts';

export interface OfflineStorageFailure {
  operation: 'load' | 'save';
  conflict: boolean;
  message: string;
}

interface Checkpoint {
  state: OfflineWorkspaceState;
  options?: OfflineSaveOptions;
}

function describeFailure(error: unknown, operation: OfflineStorageFailure['operation']): OfflineStorageFailure {
  const conflict = error instanceof OfflineStorageConflict;
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return {
      operation,
      conflict,
      message: 'Browser storage is full. Export a copy of your workspace, free storage, and retry.',
    };
  }

  return {
    operation,
    conflict,
    message: conflict
      ? 'This workspace changed in another tab. Export your draft or reload the latest saved copy.'
      : operation === 'save'
        ? 'YONOTE could not save this change. Your draft is still open; export it or retry after checking browser storage.'
        : 'YONOTE could not open local storage. Your existing data has not been removed; close other YONOTE tabs and retry.',
  };
}

function canRetryStorageError(error: unknown): boolean {
  return error instanceof DOMException
    && ['AbortError', 'InvalidStateError', 'TransactionInactiveError', 'UnknownError'].includes(error.name);
}

function sameWorkspace(current: OfflineWorkspaceState | undefined, next: OfflineWorkspaceState): boolean {
  return current?.notes === next.notes
    && current.selectedId === next.selectedId
    && current.isActive === next.isActive
    && current.appView === next.appView
    && current.isViewOnly === next.isViewOnly
    && current.liveUmlSource === next.liveUmlSource
    && current.liveMermaidSource === next.liveMermaidSource;
}

export function useOfflineWorkspace() {
  const [initial, setInitial] = useState<OfflineWorkspaceState | null>();
  const [activity, setActivity] = useState<'loading' | 'saving' | 'idle'>('loading');
  const [failure, setFailure] = useState<OfflineStorageFailure | null>(null);
  const databaseRef = useRef<OfflineDatabase | null>(null);
  const snapshotRef = useRef<OfflineSnapshot | null>(null);
  const desiredRef = useRef<Checkpoint | null>(null);
  const writerRef = useRef<Promise<boolean> | null>(null);
  const archiveWriterRef = useRef<Promise<void> | null>(null);
  const failureRef = useRef<OfflineStorageFailure | null>(null);
  const generationRef = useRef(0);

  const reportFailure = useCallback((next: OfflineStorageFailure | null) => {
    failureRef.current = next;
    setFailure(next);
  }, []);

  const loadSaved = useCallback(async (): Promise<OfflineWorkspaceState | null> => {
    const generation = generationRef.current;
    setActivity('loading');
    try {
      await writerRef.current;
      await archiveWriterRef.current;
      let database = databaseRef.current;
      let snapshot: OfflineSnapshot;
      if (database) {
        try {
          snapshot = await database.load();
        } catch (error) {
          if (!canRetryStorageError(error)) throw error;
          database.close();
          database = await openOfflineWorkspace();
          if (generation !== generationRef.current) {
            database.close();
            return null;
          }
          snapshot = database.snapshot;
        }
      } else {
        database = await openOfflineWorkspace();
        snapshot = database.snapshot;
      }

      if (generation !== generationRef.current) {
        database.close();
        return null;
      }

      databaseRef.current = database;
      snapshotRef.current = snapshot;
      desiredRef.current = { state: snapshot.state };
      reportFailure(null);
      return snapshot.state;
    } catch (error) {
      if (generation === generationRef.current) reportFailure(describeFailure(error, 'load'));
      return null;
    } finally {
      if (generation === generationRef.current) setActivity('idle');
    }
  }, [reportFailure]);

  const checkpoint = useCallback((state: OfflineWorkspaceState, retry = false, options?: OfflineSaveOptions): Promise<boolean> => {
    desiredRef.current = { state, options };
    if (archiveWriterRef.current) {
      return archiveWriterRef.current.then(() => checkpoint(state, retry, options));
    }
    const generation = generationRef.current;
    if (failureRef.current && (!retry || failureRef.current.conflict)) return Promise.resolve(false);
    if (writerRef.current) return writerRef.current;
    if (!options && sameWorkspace(snapshotRef.current?.state, state)) return Promise.resolve(true);

    const database = databaseRef.current;
    const base = snapshotRef.current;
    if (!database || !base) return Promise.resolve(false);

    setActivity('saving');
    if (retry) reportFailure(null);

    // Schedule the writer after publishing its promise so synchronous callers
    // can coalesce their snapshots without opening overlapping transactions.
    const writer = Promise.resolve().then(async () => {
      let activeDatabase = database;
      let saved = base;
      try {
        let desired = desiredRef.current;
        while (generation === generationRef.current && desired && (desired.options || !sameWorkspace(saved.state, desired.state))) {
          try {
            saved = await activeDatabase.save(saved, desired.state, desired.options);
          } catch (error) {
            if (!canRetryStorageError(error)) throw error;
            const reopened = await openOfflineWorkspace();
            if (generation !== generationRef.current) {
              reopened.close();
              return false;
            }
            if (reopened.snapshot.revision !== saved.revision) {
              reopened.close();
              throw new OfflineStorageConflict();
            }
            activeDatabase.close();
            activeDatabase = reopened;
            databaseRef.current = reopened;
            saved = reopened.snapshot;
            saved = await reopened.save(saved, desired.state, desired.options);
          }
          if (generation !== generationRef.current) return false;
          snapshotRef.current = saved;
          if (desiredRef.current === desired) desiredRef.current = { state: desired.state };
          desired = desiredRef.current;
        }
        return generation === generationRef.current;
      } catch (error) {
        if (generation === generationRef.current) reportFailure(describeFailure(error, 'save'));
        return false;
      } finally {
        if (generation === generationRef.current) {
          writerRef.current = null;
          setActivity('idle');
        }
      }
    });
    writerRef.current = writer;
    return writer;
  }, [reportFailure]);

  const getOpenDatabase = useCallback(async () => {
    await writerRef.current;
    await archiveWriterRef.current;
    const database = databaseRef.current;
    const snapshot = snapshotRef.current;
    if (!database || !snapshot) throw new Error('The offline workspace is unavailable.');
    return { database, revision: snapshot.revision };
  }, []);

  const readWithRecovery = useCallback(async <T,>(read: (database: OfflineDatabase) => Promise<T>): Promise<T> => {
    const generation = generationRef.current;
    const { database, revision } = await getOpenDatabase();
    try {
      return await read(database);
    } catch (error) {
      if (!canRetryStorageError(error)) throw error;
      const reopened = await openOfflineWorkspace();
      if (generation !== generationRef.current) {
        reopened.close();
        throw new Error('The offline workspace changed while storage was reopening. Retry the action.');
      }
      if (reopened.snapshot.revision !== revision) {
        reopened.close();
        throw new OfflineStorageConflict();
      }
      database.close();
      databaseRef.current = reopened;
      return read(reopened);
    }
  }, [getOpenDatabase]);

  const listHistory = useCallback(async (noteId: string) => {
    return readWithRecovery((database) => database.listHistory(noteId));
  }, [readWithRecovery]);

  const listTrash = useCallback(async () => {
    return readWithRecovery((database) => database.listTrash());
  }, [readWithRecovery]);

  const readArchive = useCallback(async () => {
    return readWithRecovery(async (database) => {
      const { revision } = await getOpenDatabase();
      return database.readArchive(revision);
    });
  }, [getOpenDatabase, readWithRecovery]);

  const readAttachment = useCallback(async (id: string) => {
    return readWithRecovery((database) => database.readAttachment(id));
  }, [readWithRecovery]);

  const mutateTrash = useCallback((
    mutate: (database: OfflineDatabase, snapshot: OfflineSnapshot) => Promise<OfflineSnapshot>,
  ): Promise<void> => {
    const generation = generationRef.current;
    const previousArchiveWrite = archiveWriterRef.current;
    const pendingWorkspaceWrite = writerRef.current;
    const operation = Promise.resolve(previousArchiveWrite)
      .then(() => pendingWorkspaceWrite)
      .then(async () => {
        if (generation !== generationRef.current) throw new Error('The offline workspace changed while Trash was being updated.');
        const database = databaseRef.current;
        const snapshot = snapshotRef.current;
        if (!database || !snapshot) throw new Error('The offline workspace is unavailable.');
        let activeDatabase = database;
        let updated: OfflineSnapshot;
        try {
          updated = await mutate(activeDatabase, snapshot);
        } catch (error) {
          if (!canRetryStorageError(error)) throw error;
          const reopened = await openOfflineWorkspace();
          if (generation !== generationRef.current) {
            reopened.close();
            throw new Error('The offline workspace changed while Trash was being updated.');
          }
          if (reopened.snapshot.revision !== snapshot.revision) {
            reopened.close();
            throw new OfflineStorageConflict();
          }
          activeDatabase.close();
          activeDatabase = reopened;
          databaseRef.current = reopened;
          updated = await mutate(activeDatabase, reopened.snapshot);
        }
        if (generation !== generationRef.current) throw new Error('The offline workspace changed while Trash was being updated.');
        snapshotRef.current = updated;
      });
    const settled = operation.then(() => undefined, () => undefined);
    archiveWriterRef.current = settled;
    return operation.finally(() => {
      if (archiveWriterRef.current === settled) archiveWriterRef.current = null;
    });
  }, []);

  const deleteTrashedNote = useCallback(async (record: OfflineTrashRecord) => {
    await mutateTrash((database, snapshot) => database.deleteTrashedNote(snapshot, record));
  }, [mutateTrash]);

  const emptyTrash = useCallback(async (records: OfflineTrashRecord[]) => {
    await mutateTrash((database, snapshot) => database.emptyTrash(snapshot, records));
  }, [mutateTrash]);

  useEffect(() => {
    let cancelled = false;
    void loadSaved().then((state) => {
      if (!cancelled) setInitial(state);
    });
    return () => {
      cancelled = true;
      generationRef.current++;
      databaseRef.current?.close();
      databaseRef.current = null;
      snapshotRef.current = null;
      desiredRef.current = null;
      writerRef.current = null;
      archiveWriterRef.current = null;
    };
  }, [loadSaved]);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      const desired = desiredRef.current;
      if (desired && (desired.options || !sameWorkspace(snapshotRef.current?.state, desired.state))) {
        event.preventDefault();
        event.returnValue = '';
      }
    }

    if (activity === 'saving' || failure?.operation === 'save') {
      window.addEventListener('beforeunload', warnBeforeLeaving);
      return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
    }
  }, [activity, failure]);

  return { initial, activity, failure, loadSaved, checkpoint, listHistory, listTrash, readArchive, readAttachment, deleteTrashedNote, emptyTrash };
}
