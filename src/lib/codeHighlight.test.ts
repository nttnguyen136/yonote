import assert from 'node:assert/strict';
import test from 'node:test';
import type { RootContent } from 'hast';
import { highlightCode } from './codeHighlight.ts';

function tokenText(tokens: RootContent[]): string {
  return tokens.map((token) => {
    if (token.type === 'text') return token.value;
    if (token.type === 'element') {
      assert.equal(token.tagName, 'span');
      return tokenText(token.children);
    }

    throw new Error(`Unexpected code token: ${token.type}`);
  }).join('');
}

test('registered grammars highlight code without changing the source text', () => {
  const source = 'const html = "<em>Text</em>";\n  ';
  const tokens = highlightCode(source, 'js');
  assert.ok(tokens);
  assert.ok(tokens.some((token) => token.type === 'element'));
  assert.equal(tokenText(tokens), source);

  const shellSource = 'echo "hello"';
  const shellTokens = highlightCode(shellSource, 'shell');
  assert.ok(shellTokens);
  assert.equal(tokenText(shellTokens), shellSource);
});

test('unknown languages and very large code blocks can fall back to plain text', () => {
  assert.equal(highlightCode('code', 'unknown-language'), null);
  assert.equal(highlightCode('code', 'constructor'), null);
  assert.equal(highlightCode('x'.repeat(16_001), 'javascript'), null);
});
