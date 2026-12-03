import assert from 'node:assert/strict';
import test from 'node:test';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { findMarkdownTableTarget, formatMarkdownTable, parseMarkdownTable } from './markdownTable.ts';

function tableTarget(doc: string, from: number, to = from) {
  return findMarkdownTableTarget(EditorState.create({
    doc,
    selection: { anchor: from, head: to },
    extensions: [markdown({ base: markdownLanguage })],
  }));
}

test('GFM table cells preserve escaped pipes, Markdown spans, and alignment', () => {
  const table = parseMarkdownTable('| **Name** | `Case\\|s` |', '| :--- | ---: |', ['| A\\|B |', '| B | C |']);
  assert.ok(table);
  assert.deepEqual(table.headers, ['**Name**', '`Case\\|s`']);
  assert.deepEqual(table.alignments, ['left', 'right']);
  assert.deepEqual(table.rows, [['A\\|B', ''], ['B', 'C']]);
  table.rows[1][1] = 'C | D';
  assert.equal(formatMarkdownTable(table), '| **Name** | `Case\\|s` |\n| :--- | ---: |\n| A\\|B |  |\n| B | C \\| D |');
});

test('existing adjacent content stays outside a selected table transaction', () => {
  const doc = 'Before\n\n> | A | B |\n> | - | :-: |\n> | X | Y |\n\nAfter';
  const target = tableTarget(doc, doc.indexOf('A |'), doc.indexOf('Y |') + 4);
  assert.ok(typeof target !== 'string' && target.existing);
  assert.deepEqual(target.table.alignments, ['default', 'center']);
  target.table.rows[0][0] = 'Z';
  const updated = doc.slice(0, target.from) + formatMarkdownTable(target.table, target.linePrefix) + doc.slice(target.to);
  assert.equal(updated, 'Before\n\n> | A | B |\n> | --- | :---: |\n> | Z | Y |\n\nAfter');
});

test('insertion keeps selected prose and creates a separate Markdown block', () => {
  const doc = 'Keep this paragraph\n\nNext paragraph';
  const target = tableTarget(doc, 0, 9);
  assert.ok(typeof target !== 'string' && !target.existing);
  assert.equal(target.from, target.to);
  const inserted = doc.slice(0, target.from) + target.before + formatMarkdownTable(target.table) + target.after + doc.slice(target.to);
  assert.match(inserted, /^Keep this paragraph\n\n\| Column 1 \| Column 2 \|[\s\S]*\n\nNext paragraph$/);
});

test('the table editor leaves fenced code and extra source cells intact', () => {
  const code = '```md\n| H |\n| --- |\n```';
  assert.match(String(tableTarget(code, code.indexOf('H'))), /outside the code block/);
  const table = '| A | B |\n| --- | --- |\n| X | Y | Z |';
  assert.match(String(tableTarget(table, table.indexOf('X'))), /cells beyond its header/);
});
