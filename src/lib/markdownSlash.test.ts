import assert from 'node:assert/strict';
import test from 'node:test';
import { CompletionContext } from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { findMarkdownActions, markdownActions } from '../components/MarkdownEditor/markdownCommands.ts';
import { slashCommands } from '../components/MarkdownEditor/markdownSlash.ts';

const completeSlash = slashCommands(markdownActions);

async function suggestions(doc: string, options: { pos?: number; readOnly?: boolean } = {}) {
  const pos = options.pos ?? doc.length;
  const state = EditorState.create({
    doc,
    selection: { anchor: pos },
    extensions: [markdown({ base: markdownLanguage }), EditorState.readOnly.of(options.readOnly ?? false)],
  });
  return completeSlash(new CompletionContext(state, pos, false));
}

test('slash completion uses the command palette registry and supports command aliases', async () => {
  const math = await suggestions('Paragraph\n\n/latex');
  assert.equal(math?.from, 11);
  assert.deepEqual(math?.options.map(({ label }) => label), [
    'Insert inline math',
    'Insert display math',
  ]);
  assert.deepEqual((await suggestions('/inline-math'))?.options.map(({ label }) => label), ['Insert inline math']);
  assert.deepEqual(findMarkdownActions(markdownActions, ' STRONG ').map(({ title }) => title), ['Bold']);
  assert.equal(await suggestions('/undo'), null);
});

test('slash completion preserves code, ordinary slash text, and read-only content', async () => {
  assert.equal(await suggestions('```sh\n/bold\n```', { pos: 11 }), null);
  assert.equal(await suggestions('/bold', { readOnly: true }), null);
  assert.equal(await suggestions('text /bold'), null);
  assert.equal(await suggestions('/bold trailing', { pos: 5 }), null);
  assert.equal(await suggestions('/usr/bin'), null);
});
