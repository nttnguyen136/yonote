import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { createMarkdownZipEntries, exportMarkdownZip, prepareBulkMarkdownImport } from './bulkMarkdown.ts';
import { MAX_MARKDOWN_FILE_BYTES } from './markdownImport.ts';

test('bulk import prepares independent notes and reports invalid files before the workspace changes', async () => {
  const unreadable = {
    name: 'unreadable.md',
    size: 15,
    async arrayBuffer(): Promise<ArrayBuffer> {
      throw new Error('Read failed');
    },
  };
  const oversized = {
    name: 'oversized.md',
    size: MAX_MARKDOWN_FILE_BYTES + 1,
    async arrayBuffer(): Promise<ArrayBuffer> {
      throw new Error('This file should be rejected before reading');
    },
  };
  const { accepted, rejected } = await prepareBulkMarkdownImport([
    new File(['# Một ghi chú\r\n'], 'Notes.md'),
    new File(['image'], 'notes.png'),
    new File([new Uint8Array([0xc3, 0x28])], 'invalid.md'),
    unreadable,
    oversized,
    new File(['Second note'], 'Notes.txt'),
    new File([], 'Empty.markdown'),
  ], 100);

  assert.deepEqual(accepted.map(({ title, content, importedAt }) => [title, content, importedAt]), [
    ['Notes', '# Một ghi chú\r\n', 100],
    ['Notes', 'Second note', 100],
    ['Empty', '', 100],
  ]);
  assert.deepEqual(rejected.map(({ fileName }) => fileName), [
    'notes.png', 'invalid.md', 'unreadable.md', 'oversized.md',
  ]);
  assert.match(rejected[1]!.reason, /valid UTF-8/);
  assert.match(rejected[3]!.reason, /1 MB/);
});

test('ZIP entry paths handle case collisions, reserved names and path separators safely', () => {
  const titles = ['Report', 'report', 'report-2', '../escape\\new', 'CON.txt', '', '📝'.repeat(120)];
  const entries = createMarkdownZipEntries(titles.map((title, index) => ({
    title, id: String(index), content: String(index),
  })));
  const paths = Object.keys(entries);
  assert.deepEqual(paths.slice(0, 3), ['notes/Report.md', 'notes/report-2.md', 'notes/report-2-2.md']);
  assert.ok(paths.includes('notes/_CON.txt.md'));
  assert.ok(paths.includes('notes/note.md'));
  assert.equal(new Set(paths.map((path) => path.toLowerCase())).size, paths.length);
  for (const path of paths) {
    const filename = path.slice('notes/'.length);
    assert.ok(filename.endsWith('.md') && !/[\\/]/.test(filename));
    assert.ok(new TextEncoder().encode(filename).byteLength <= 255);
  }
});

test('workspace Markdown ZIP output is reproducible and decodes to original Markdown and diagram text', async () => {
  const notes = [
    { id: 'b', title: 'Équation', content: '$x^2$\n' },
    { id: 'a', title: 'Checklist', content: '# Tasks\r\n- [ ] 📝\r\n' },
  ];
  const diagrams = { liveMermaidSource: 'graph TD\nA-->B', liveUmlSource: '@startuml\n@enduml' };
  const archive = await exportMarkdownZip(notes, diagrams);
  assert.deepEqual(archive, await exportMarkdownZip([...notes].reverse(), diagrams));

  const text = new TextDecoder();
  const decoded = Object.fromEntries(
    Object.entries(unzipSync(archive)).map(([path, bytes]) => [path, text.decode(bytes)]),
  );
  assert.deepEqual(decoded, {
    'notes/Checklist.md': notes[1]!.content,
    'notes/Équation.md': notes[0]!.content,
    'diagrams/mermaid.mmd': diagrams.liveMermaidSource,
    'diagrams/plantuml.puml': diagrams.liveUmlSource,
  });
});
test('ZIP exports attachment bytes and rewrites only parsed attachment destinations', () => {
  const id = '8ef8cf21-971e-429b-b524-755f53a771cc';
  const path = `/__yonote/local-attachments/${id}`;
  const text = `![An image](${path})\n\n\`[example](${path})\`\n`;
  const entries = createMarkdownZipEntries([{ id: 'note-id', title: 'Note', content: text }], undefined, [{
    id, name: 'my image.png', type: 'image/png', createdAt: 1, bytes: new Uint8Array([1, 2]),
  }]);

  assert.deepEqual(entries[`attachments/${id}-my image.png`], new Uint8Array([1, 2]));
  assert.equal(new TextDecoder().decode(entries['notes/Note.md']), `![An image](../attachments/${id}-my%20image.png)\n\n\`[example](${path})\`\n`);
});
