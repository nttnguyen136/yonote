import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import assert from 'node:assert/strict';
import test from 'node:test';
import { recoverTrashedNote, restoreNoteVersion } from './offlineArchive.ts';
import { openOfflineWorkspace } from './offlineDatabase.ts';
import type { OfflineAttachment } from './offlineAttachments.ts';
import { createDefaultOfflineWorkspaceState } from './offlineStorage.ts';

const legacyState = {
  ...createDefaultOfflineWorkspaceState(1000, 'stable-offline-id'),
  isActive: true,
  isViewOnly: true,
  liveMermaidSource: 'flowchart LR\nA --> B',
};
const legacyRaw = JSON.stringify(legacyState);
const legacy = { getItem: () => legacyRaw };

test('legacy migration is recoverable and idempotent across database opens', async () => {
  const factory = new IDBFactory();
  await assert.rejects(
    () => openOfflineWorkspace(factory, { getItem: () => '{invalid' }),
    /legacy workspace could not be read/,
  );

  const first = await openOfflineWorkspace(factory, legacy);
  assert.deepEqual(first.snapshot.state, legacyState);
  const renamed = { ...legacyState.notes[0], title: 'Edited after migration' };
  await first.save(first.snapshot, { ...first.snapshot.state, notes: [renamed] });
  first.close();

  const reopened = await openOfflineWorkspace(factory, { getItem: () => { throw new Error('Re-read legacy data'); } });
  assert.deepEqual(reopened.snapshot.state.notes, [renamed]);
  assert.equal(reopened.snapshot.state.liveMermaidSource, legacyState.liveMermaidSource);
  assert.equal(legacy.getItem(), legacyRaw);
  reopened.close();
});

test('history coalesces neighboring edits and a restore saves the current version', async () => {
  const workspace = await openOfflineWorkspace(new IDBFactory(), legacy);
  const initial = workspace.snapshot;
  const original = initial.state.notes[0];
  const first = await workspace.save(initial, {
    ...initial.state, notes: [{ ...original, content: 'first edit' }],
  });
  const second = await workspace.save(first, {
    ...first.state, notes: [{ ...first.state.notes[0], content: 'second edit' }],
  });
  const previous = await workspace.listHistory(original.id);
  assert.equal(previous.length, 1);
  assert.deepEqual(previous[0].note, original);

  const restored = await workspace.save(second, restoreNoteVersion(second.state, previous[0]), { checkpointNoteId: original.id });
  assert.equal(restored.state.notes[0].content, original.content);
  assert.ok((await workspace.listHistory(original.id)).some((version) => version.note.content === 'second edit'));
  workspace.close();
});

test('trash recovery retains the ID and attachment bytes, and attachment errors roll back all stores', async () => {
  const workspace = await openOfflineWorkspace(new IDBFactory(), legacy);
  const attachment: OfflineAttachment = {
    id: 'sample-file', name: 'sample.txt', type: 'text/plain',
    bytes: new Uint8Array([1, 2, 3]), createdAt: 1000,
  };
  const original = workspace.snapshot.state.notes[0];
  const attached = await workspace.save(workspace.snapshot, workspace.snapshot.state, { newAttachment: attachment });
  const archived = await workspace.save(attached, { ...attached.state, notes: [], selectedId: null });
  const trash = await workspace.listTrash();
  assert.deepEqual(trash[0].note, original);
  assert.deepEqual(await workspace.readAttachment(attachment.id), attachment);

  const recovered = await workspace.save(archived, recoverTrashedNote(archived.state, trash[0]));
  assert.equal(recovered.state.selectedId, original.id);
  await assert.rejects(
    () => workspace.save(recovered, { ...recovered.state, notes: [], selectedId: null }, {
      newAttachment: { ...attachment, bytes: new Uint8Array([4]) },
    }),
    /same ID as a different file/,
  );
  assert.deepEqual(await workspace.load(), recovered);
  assert.deepEqual(await workspace.listTrash(), []);
  assert.deepEqual((await workspace.readArchive(recovered.revision)).attachments, [attachment]);
  workspace.close();
});

test('a stale tab cannot overwrite the workspace or publish archive records', async () => {
  const factory = new IDBFactory();
  const first = await openOfflineWorkspace(factory, legacy);
  const stale = await openOfflineWorkspace(factory, legacy);
  const saved = await first.save(first.snapshot, { ...first.snapshot.state, isViewOnly: false });
  await assert.rejects(
    () => stale.save(stale.snapshot, { ...stale.snapshot.state, notes: [], selectedId: null }),
    /changed in another tab/,
  );
  assert.deepEqual(await stale.load(), saved);
  assert.deepEqual(await first.listTrash(), []);
  first.close();
  stale.close();
});

test('restoring an active note over a different trashed copy preserves the trashed content in history', async () => {
  const workspace = await openOfflineWorkspace(new IDBFactory(), legacy);
  const original = workspace.snapshot.state.notes[0];
  const archived = await workspace.save(workspace.snapshot, { ...workspace.snapshot.state, notes: [], selectedId: null });
  const incoming = { ...original, content: 'Different backup content' };
  const restored = await workspace.save(archived, { ...archived.state, notes: [incoming], selectedId: incoming.id });

  assert.deepEqual(restored.state.notes, [incoming]);
  assert.deepEqual(await workspace.listTrash(), []);
  assert.deepEqual((await workspace.listHistory(incoming.id)).map((record) => record.note), [original]);
  workspace.close();
});
