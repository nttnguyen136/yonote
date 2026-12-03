import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { rehypeMarkdownTasks, setMarkdownTaskChecked } from './markdownTasks.ts';

function taskOffsets(source: string): number[] {
  const html = renderToStaticMarkup(createElement(ReactMarkdown, {
    children: source,
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeSanitize, rehypeMarkdownTasks],
    skipHtml: true,
    components: {
      input({ node, ...props }) {
        return createElement('input', { ...props, 'data-offset': node?.data?.taskMarkerOffset });
      },
    },
  }));
  return Array.from(html.matchAll(/data-offset="(\d+)"/g), ([, value]) => Number(value));
}

test('updates the exact nested or ordered GFM task when labels are repeated', () => {
  const source = '123. [ ] Same\n     - [X] Same\n     - [ ] Same\n124. [ ] Same';
  const offsets = taskOffsets(source);

  assert.deepEqual(offsets, [...source.matchAll(/\[[ xX]\]/g)].map((match) => match.index));
  assert.equal(setMarkdownTaskChecked(source, offsets[2], true), '123. [ ] Same\n     - [X] Same\n     - [x] Same\n124. [ ] Same');
  assert.equal(setMarkdownTaskChecked(source, offsets[1], false), '123. [ ] Same\n     - [ ] Same\n     - [ ] Same\n124. [ ] Same');
});

test('uses parser-recognized task positions across blockquotes, CRLF and continuation lines', () => {
  const source = '> - [x] **Same**\r\n> -\r\n>   [ ] Same\r\n\r\n`- [ ] Code`\r\n\r\n```md\r\n- [ ] Fenced\r\n```\r\n';
  const offsets = taskOffsets(source);

  assert.deepEqual(offsets, [source.indexOf('[x]'), source.indexOf('[ ]')]);
  assert.equal(setMarkdownTaskChecked(source, offsets[1], true), source.replace('[ ] Same', '[x] Same'));
});

test('rejects a missing or misaligned marker and preserves already-checked uppercase tasks', () => {
  assert.equal(setMarkdownTaskChecked('- [ ] A', 1, true), null);
  assert.equal(setMarkdownTaskChecked('- no task', 2, true), null);
  assert.equal(setMarkdownTaskChecked('- [X] A', 2, true), '- [X] A');
});
