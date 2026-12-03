import assert from 'node:assert/strict';
import test from 'node:test';
import rehypeSanitize from 'rehype-sanitize';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { rehypeCallouts } from './markdownCallouts.ts';

const markdown = unified()
  .use(remarkParse)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeCallouts);

test('GitHub alert markers become accessible callouts and preserve formatted content', () => {
  for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
    const source = `> [!${kind}]\n> **Write Markdown**`;
    const tree = markdown.runSync(markdown.parse(source), source);
    const callout = tree.children[0];
    assert.ok(callout.type === 'element');
    assert.equal(callout.tagName, 'aside');
    assert.deepEqual(callout.properties.className, ['markdown-callout', `markdown-callout-${kind.toLowerCase()}`]);
    const [, title, body] = callout.children;
    assert.ok(title.type === 'element');
    assert.deepEqual(title.children, [{ type: 'text', value: kind[0] + kind.slice(1).toLowerCase() }]);
    assert.ok(body.type === 'element' && body.children[0].type === 'element');
    assert.equal(body.children[0].tagName, 'strong');
  }
});

test('recognizes hard breaks, paragraph breaks, and marker-only callouts', () => {
  for (const separator of ['  \n', '\n>\n']) {
    const source = `> [!TIP]${separator}> Content`;
    const tree = markdown.runSync(markdown.parse(source), source);
    const callout = tree.children[0];
    assert.ok(callout.type === 'element');
    assert.equal(callout.tagName, 'aside');
    const paragraphs = callout.children.filter((child) => child.type === 'element' && child.tagName === 'p');
    assert.equal(paragraphs.length, 2);
    const body = paragraphs[1];
    assert.ok(body.type === 'element');
    const first = body.children[0];
    assert.ok(first.type === 'text');
    assert.equal(first.value, 'Content');
  }

  const source = '> [!NOTE]';
  const tree = markdown.runSync(markdown.parse(source), source);
  const callout = tree.children[0];
  assert.ok(callout.type === 'element');
  assert.equal(callout.tagName, 'aside');
  assert.equal(callout.children.filter((child) => child.type === 'element').length, 1);
});

test('keeps ordinary quotes, escaped markers, and nested blockquotes as Markdown', () => {
  for (const source of [
    '> [!UNKNOWN]\n> Content',
    '> \\[!NOTE]\n> Content',
    '> [!NOTE] **same line**',
    '> Ordinary quote\n> [!NOTE]',
    '> > [!NOTE]\n> > Nested content',
  ]) {
    const tree = markdown.runSync(markdown.parse(source), source);
    const quote = tree.children[0];
    assert.ok(quote.type === 'element');
    assert.equal(quote.tagName, 'blockquote');
    assert.ok(!JSON.stringify(quote).includes('markdown-callout'));
  }
});
