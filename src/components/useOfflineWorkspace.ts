import { useCallback, useEffect, useRef, useState } from 'react';
import type { OfflineSaveOptions } from '../lib/offlineArchive.ts';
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
    message: error instanceof Error ? error.message : 'Browser storage is unavailable.',
  };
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
      let database = databaseRef.current;
      let snapshot: OfflineSnapshot;
      if (database) {
        snapshot = await database.load();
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
      let saved = base;
      try {
        let desired = desiredRef.current;
        while (generation === generationRef.current && desired && (desired.options || !sameWorkspace(saved.state, desired.state))) {
          saved = await database.save(saved, desired.state, desired.options);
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
    const database = databaseRef.current;
    const snapshot = snapshotRef.current;
    if (!database || !snapshot) throw new Error('The offline workspace is unavailable.');
    return { database, revision: snapshot.revision };
  }, []);

  const listHistory = useCallback(async (noteId: string) => {
    const { database } = await getOpenDatabase();
    return database.listHistory(noteId);
  }, [getOpenDatabase]);

  const listTrash = useCallback(async () => {
    const { database } = await getOpenDatabase();
    return database.listTrash();
  }, [getOpenDatabase]);

  const readArchive = useCallback(async () => {
    const { database, revision } = await getOpenDatabase();
    return database.readArchive(revision);
  }, [getOpenDatabase]);

  const readAttachment = useCallback(async (id: string) => {
    const { database } = await getOpenDatabase();
    return database.readAttachment(id);
  }, [getOpenDatabase]);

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

  return { initial, activity, failure, loadSaved, checkpoint, listHistory, listTrash, readArchive, readAttachment };
}
