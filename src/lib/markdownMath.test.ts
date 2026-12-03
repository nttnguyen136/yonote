import test from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkMath from 'remark-math';
import { equationOptions, markdownSchema } from './markdownMath.ts';

test('math markers survive sanitization while raw markup and code stay literal', () => {
  const html = renderToStaticMarkup(createElement(ReactMarkdown, {
    children: 'Use $x^2$, `\u0024code\u0024`, and \\$10.\n\n$$\nx + y\n$$\n\n<script>blocked</script>',
    remarkPlugins: [remarkMath],
    rehypePlugins: [[rehypeSanitize, markdownSchema]],
    skipHtml: true,
  }));

  assert.match(html, /class="language-math math-inline">x\^2/);
  assert.match(html, /class="language-math math-display">x \+ y/);
  assert.match(html, /<code>\$code\$<\/code>/);
  assert.match(html, /\$10/);
  assert.equal(/<script|blocked/.test(html), false);
});

test('KaTeX produces accessible math, refuses resource commands and caps expansion', () => {
  const html = katex.renderToString('x^2', equationOptions);
  assert.match(html, /<math[ >]/);

  const untrusted = katex.renderToString(String.raw`\includegraphics{https://example.test/picture}`, equationOptions);
  assert.equal(/<img|src=/.test(untrusted), false);
  assert.throws(() => katex.renderToString(String.raw`\def\loop{\loop}\loop`, equationOptions));
});
