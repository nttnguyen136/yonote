import assert from 'node:assert/strict';
import test from 'node:test';
import type { OfflineArchive } from './offlineArchive.ts';
import { MAX_ATTACHMENT_BYTES } from './offlineAttachments.ts';
import { createOfflineNote } from './offlineStorage.ts';
import type { OfflineWorkspaceState } from './offlineStorage.ts';
import {
  MAX_WORKSPACE_BACKUP_BYTES,
  parseWorkspaceBackup,
  planWorkspaceRestore,
  serializeWorkspaceBackup,
} from './workspaceBackup.ts';

const now = 1_765_000_000_000;
const note = createOfflineNote('Tiếng Việt', '# Draft\n\nUncommitted details 📝\n', now, 'note-1');
const snapshot: OfflineWorkspaceState = {
  isActive: true,
  appView: 'uml',
  notes: [note],
  selectedId: note.id,
  isViewOnly: true,
  liveUmlSource: '@startuml\nReader -> Draft\n@enduml',
  liveMermaidSource: 'flowchart LR\nReader --> Draft',
};

test('backup round-trips offline draft Markdown, diagrams, and interaction state', () => {
  const backup = parseWorkspaceBackup(serializeWorkspaceBackup(snapshot, now));
  assert.equal(backup.version, 1);
  assert.equal(backup.exportedAt, now);
  assert.deepEqual(backup.workspace, snapshot);

  const empty = { ...snapshot, notes: [], selectedId: null };
  assert.deepEqual(parseWorkspaceBackup(serializeWorkspaceBackup(empty, now)).workspace, empty);
});

test('backup rejects malformed data, unrecognized fields, and future versions as a whole', () => {
  const valid = parseWorkspaceBackup(serializeWorkspaceBackup(snapshot, now));
  const invalidWorkspaces = [
    { ...snapshot, notes: [note, { ...note, id: 'note-2', content: 42 }] },
    { ...snapshot, notes: [note, { ...note, title: 'Duplicate' }] },
    { ...snapshot, selectedId: 'missing' },
    { ...snapshot, appView: 'unknown-view' },
    { ...snapshot, history: [] },
  ];

  for (const workspace of invalidWorkspaces) {
    assert.throws(
      () => parseWorkspaceBackup(JSON.stringify({ ...valid, workspace })),
      /invalid or unsupported records/,
    );
  }
  assert.throws(() => parseWorkspaceBackup('{"format":'), /not valid JSON/);
  assert.throws(() => parseWorkspaceBackup(JSON.stringify(snapshot)), /Choose a YONOTE workspace backup/);
  assert.throws(
    () => parseWorkspaceBackup(JSON.stringify({ ...valid, version: 4, attachments: [] })),
    /cannot restore the backup format/,
  );
  assert.throws(
    () => serializeWorkspaceBackup({ ...snapshot, notes: [note, note] }, now),
    /cannot be exported/,
  );
});

test('version 3 backups round-trip attachment bytes and reject invalid attachments before restore', () => {
  const attachment = {
    id: '0b81dff5-3dd4-4357-ba24-9315bb54f1a8',
    name: 'example.png',
    type: 'image/png',
    createdAt: now,
    bytes: new Uint8Array([0, 52, 128, 255]),
  };
  const archive: OfflineArchive = { history: [], trash: [], attachments: [attachment] };
  const serialized = serializeWorkspaceBackup(snapshot, now, archive);
  const restored = parseWorkspaceBackup(serialized);

  assert.equal(restored.version, 3);
  assert.deepEqual(restored.archive, archive);
  assert.deepEqual(planWorkspaceRestore(snapshot, restored).archive, archive);

  const wire = JSON.parse(serialized) as {
    archive: { attachments: Array<{ name: string; base64: string }> };
  };
  const record = wire.archive.attachments[0]!;
  const invalidAttachments = [
    [{ ...record, name: '../example.png' }],
    [{ ...record, base64: 'a===' }],
    [{ ...record, base64: 'A'.repeat(4 * Math.ceil(MAX_ATTACHMENT_BYTES / 3) + 4) }],
    [record, record],
  ];
  for (const attachments of invalidAttachments) {
    assert.throws(
      () => parseWorkspaceBackup(JSON.stringify({ ...wire, archive: { ...wire.archive, attachments } })),
      /invalid attachment records/,
    );
  }
});

test('version 2 backups round-trip historical revisions and trashed notes while version 1 remains readable', () => {
  const deleted = createOfflineNote('Gone', 'Recover me', now, 'note-2');
  const archive: OfflineArchive = {
    history: [
      { id: 'historic-active', note: { ...note, content: 'An older draft' }, savedAt: now },
      { id: 'historic-trash', note: deleted, savedAt: now },
    ],
    trash: [{ note: deleted, deletedAt: now }],
  };
  const backup = parseWorkspaceBackup(serializeWorkspaceBackup(snapshot, now, archive));
  assert.equal(backup.version, 2);
  assert.deepEqual(backup.archive, archive);
  assert.deepEqual(planWorkspaceRestore(snapshot, backup).archive, archive);
  assert.equal(parseWorkspaceBackup(serializeWorkspaceBackup(snapshot, now)).archive, undefined);
});

test('version 2 backups reject incomplete archives, duplicate revisions and active Trash collisions', () => {
  const archive: OfflineArchive = {
    history: [{ id: 'earlier', note, savedAt: now }],
    trash: [],
  };
  const backup = parseWorkspaceBackup(serializeWorkspaceBackup(snapshot, now, archive));
  const invalidArchives = [
    { history: [] },
    { ...archive, history: [...archive.history, ...archive.history] },
    { ...archive, trash: [{ note, deletedAt: now }] },
    { ...archive, history: [{ ...archive.history[0], savedAt: 'yesterday' }] },
  ];
  for (const invalidArchive of invalidArchives) {
    assert.throws(
      () => parseWorkspaceBackup(JSON.stringify({ ...backup, archive: invalidArchive })),
      /invalid note history or Trash/,
    );
  }
});

test('backup rejects archives over the UTF-8 byte limit before parsing', () => {
  const oversized = '漢'.repeat(Math.floor(MAX_WORKSPACE_BACKUP_BYTES / 3) + 1);
  assert.throws(() => parseWorkspaceBackup(oversized), /64 MiB size limit/);
});

test('restore preview is deterministic and additive restores keep current drafts and settings', () => {
  const unchanged = createOfflineNote('Already present', 'Same', now, 'note-2');
  const independent = createOfflineNote(note.title, 'Different ID', now, 'note-3');
  const backupSnapshot: OfflineWorkspaceState = {
    ...snapshot,
    isActive: false,
    notes: [unchanged, { ...note, title: 'Old title', content: 'Old draft' }, independent],
    selectedId: independent.id,
    liveMermaidSource: 'flowchart LR\nBackup --> Source',
  };
  const current = { ...snapshot, notes: [note, unchanged] };
  const backup = parseWorkspaceBackup(serializeWorkspaceBackup(backupSnapshot, now));
  const plan = planWorkspaceRestore(current, backup);

  assert.deepEqual(plan.additions, [independent]);
  assert.deepEqual(plan.unchangedIds, [unchanged.id]);
  assert.deepEqual(plan.conflicts, [{ id: note.id, currentTitle: note.title, backupTitle: 'Old title' }]);
  assert.deepEqual(plan.additiveState, { ...current, notes: [note, unchanged, independent] });
  assert.deepEqual(plan.replacementState, { ...backupSnapshot, isActive: true });
  assert.deepEqual(current.notes, [note, unchanged]);

  const repeated = planWorkspaceRestore(plan.additiveState, backup);
  assert.deepEqual(repeated.additions, []);
  assert.deepEqual(repeated.additiveState, plan.additiveState);
});
