import type { Element, Root } from 'hast';
import type { Plugin } from 'unified';

const calloutTitles = new Map([
  ['NOTE', 'Note'],
  ['TIP', 'Tip'],
  ['IMPORTANT', 'Important'],
  ['WARNING', 'Warning'],
  ['CAUTION', 'Caution'],
]);

/** Rewrites recognized markers after sanitization using only fixed markup. */
export const rehypeCallouts: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file);

  for (const quote of tree.children) {
    if (quote.type !== 'element' || quote.tagName !== 'blockquote') continue;

    const paragraphIndex = quote.children.findIndex((child) => child.type === 'element');
    const paragraph = quote.children[paragraphIndex];
    if (paragraph?.type !== 'element' || paragraph.tagName !== 'p') continue;

    const [first, second, third] = paragraph.children;
    if (first?.type !== 'text') continue;

    const marker = /^\[!([A-Z]+)\][ \t]*(\r?\n|$)/.exec(first.value);
    const title = marker && calloutTitles.get(marker[1]);
    const offset = first.position?.start.offset;
    if (!marker || !title || offset === undefined || !source.startsWith(`[!${marker[1]}]`, offset)) continue;

    const isHardBreak = second?.type === 'element' && second.tagName === 'br';
    if (!marker[2] && second && !isHardBreak) continue;

    if (isHardBreak && !marker[2]) {
      paragraph.children.splice(0, third?.type === 'text' && third.value === '\n' ? 3 : 2);
    } else {
      first.value = first.value.slice(marker[0].length);
      if (!first.value) paragraph.children.shift();
    }

    const label: Element = {
      type: 'element',
      tagName: 'p',
      properties: { className: ['markdown-callout-title'] },
      children: [{ type: 'text', value: title }],
    };
    quote.tagName = 'aside';
    quote.properties = { className: ['markdown-callout', `markdown-callout-${marker[1].toLowerCase()}`] };
    quote.children.splice(paragraphIndex, paragraph.children.length ? 0 : 1, label);
  }
};
