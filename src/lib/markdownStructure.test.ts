import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import { rehypeMarkdownStructure } from './markdownStructure.ts';

function render(markdown: string): string {
  return renderToStaticMarkup(createElement(ReactMarkdown, {
    children: markdown,
    remarkPlugins: [remarkFrontmatter, remarkGfm],
    rehypePlugins: [rehypeSanitize, rehypeMarkdownStructure],
    skipHtml: true,
  }));
}

test('renders a collapsible contents list and rewrites heading fragments to unique sanitized IDs', () => {
  const html = render([
    '# Getting **started**',
    '## Cà phê',
    '## Cà phê',
    '[Jump](#cà-phê-1)',
  ].join('\n\n'));

  assert.deepEqual(html.match(/<details[^>]*><summary>Contents<\/summary>/g), [
    '<details class="markdown-toc"><summary>Contents</summary>',
  ]);
  assert.match(html, /<a href="#user-content-getting-started">Getting started<\/a>/);
  assert.match(html, /<h2 id="user-content-cà-phê" tabindex="-1" data-markdown-heading="Cà phê" data-markdown-offset="23">/);
  assert.match(html, /<h2 id="user-content-cà-phê-1" tabindex="-1" data-markdown-heading="Cà phê" data-markdown-offset="34">/);
  assert.match(html, /<a href="#user-content-c%C3%A0-ph%C3%AA-1">Cà phê<\/a>/);
  assert.match(html, /<a href="#user-content-c%C3%A0-ph%C3%AA-1">Jump<\/a>/);
});

test('keeps the footnote label out of the TOC and resolves multiple footnote references after sanitization', () => {
  const html = render('# fn-1\n\nA reference[^1] and another[^1], plus [^é].\n\n[^1]: One.\n[^é]: Two.');
  const ids = new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g), ([, id]) => id));
  const links = Array.from(html.matchAll(/href="#([^"]+)"/g), ([, href]) => decodeURIComponent(href));

  assert.equal(html.includes('<details'), false);
  assert.match(html, /href="#user-content-user-content-fn-1"[^>]+data-footnote-ref/);
  assert.match(html, /href="#user-content-user-content-fnref-1-2"[^>]+data-footnote-backref/);
  assert.equal(links.every((id) => ids.has(id)), true);
});

test('hides leading YAML, preserves thematic breaks, and gives aligned tables a focusable scroll region', () => {
  const html = render('---\nprivate-field: a value\n---\n\n---\n\n| First | Last |\n| :--- | ---: |\n| One | Two |');

  assert.equal(html.includes('private-field'), false);
  assert.match(html, /<hr\/>/);
  assert.match(html, /<div class="markdown-table-scroll" role="region" aria-label="Markdown table" tabindex="0"><table>/);
  assert.match(html, /<th style="text-align:right">Last<\/th>/);
});
