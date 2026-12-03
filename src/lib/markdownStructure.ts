import type { Element, ElementContent, Properties, Root } from 'hast';

const ID_PREFIX = 'user-content-';
const HEADING_TAG = /^h([1-6])$/;

interface Heading {
  element: Element;
  level: number;
  title: string;
}

export interface MarkdownOutlineEntry {
  id: string;
  title: string;
  level: number;
  sourceOffset: number | undefined;
}

function element(tagName: string, properties: Properties, children: ElementContent[]): Element {
  return { type: 'element', tagName, properties, children };
}

function textElement(tagName: string, properties: Properties, value: string): Element {
  return element(tagName, properties, [{ type: 'text', value }]);
}

function headingText(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  if (node.type !== 'element') return '';
  if (node.tagName === 'img') return node.properties.alt ?? '';
  if (node.tagName === 'br') return ' ';
  if (node.properties.dataFootnoteRef !== undefined) return '';
  return node.children.map(headingText).join('');
}

function headingSlug(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'heading';
}

function fragmentIds(hash: string): string[] {
  if (!hash.startsWith('#') || hash.length === 1) return [];
  const raw = hash.slice(1);
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // A sanitized footnote ID can contain literal percent escapes.
  }
  return [decoded, raw, `${ID_PREFIX}${decoded}`, `${ID_PREFIX}${raw}`];
}

function addTableOfContents(tree: Root, headings: Heading[]): void {
  if (headings.length < 2) return;
  const firstLevel = headings.reduce((level, heading) => Math.min(level, heading.level), 6);
  const entries = headings.map(({ element: heading, title, level }) =>
    element('li', { dataDepth: level - firstLevel }, [
      textElement('a', { href: `#${encodeURIComponent(heading.properties.id ?? '')}` }, title),
    ]),
  );
  tree.children.unshift(element('details', { className: ['markdown-toc'] }, [
    textElement('summary', {}, 'Contents'),
    element('nav', { ariaLabel: 'Table of contents' }, [element('ul', {}, entries)]),
  ]));
}

/** Run after sanitization so generated IDs and fragment links agree. */
export function rehypeMarkdownStructure() {
  return (tree: Root): void => {
    const headings: Heading[] = [];
    const links: Element[] = [];
    const ids = new Set<string>();

    function visit(parent: Root | Element, insideFootnotes = false): void {
      for (let index = 0; index < parent.children.length; index += 1) {
        const child = parent.children[index];
        if (child.type !== 'element') continue;

        const { id, href, dataFootnotes } = child.properties;
        if (typeof id === 'string') ids.add(id);
        if (child.tagName === 'a' && href?.startsWith('#')) links.push(child);

        const inFootnotes = insideFootnotes || dataFootnotes !== undefined;
        const heading = inFootnotes ? null : HEADING_TAG.exec(child.tagName);
        if (heading) {
          const title = child.children.map(headingText).join('').trim() || 'Heading';
          headings.push({ element: child, level: Number(heading[1]), title });
        }

        visit(child, inFootnotes);

        if (child.tagName === 'table') {
          parent.children[index] = element('div', {
            className: ['markdown-table-scroll'],
            role: 'region',
            ariaLabel: 'Markdown table',
            tabIndex: 0,
          }, [child]);
        }
      }
    }

    visit(tree);

    const nextSuffix = new Map<string, number>();
    for (const { element: heading, title } of headings) {
      const base = `${ID_PREFIX}${headingSlug(title)}`;
      let suffix = nextSuffix.get(base) ?? 0;
      let id = suffix === 0 ? base : `${base}-${suffix}`;
      while (ids.has(id)) {
        suffix += 1;
        id = `${base}-${suffix}`;
      }
      nextSuffix.set(base, suffix + 1);
      ids.add(id);
      heading.properties.id = id;
      heading.properties.dataMarkdownHeading = title;
      heading.properties.dataMarkdownOffset = heading.position?.start.offset;
      heading.children.push(textElement('a', {
        className: ['markdown-heading-anchor'],
        href: `#${encodeURIComponent(id)}`,
        ariaLabel: `Link to ${title}`,
      }, '#'));
    }

    for (const link of links) {
      const { href = '', dataFootnoteRef, dataFootnoteBackref } = link.properties;
      const footnoteTarget = `${ID_PREFIX}${href.slice(1)}`;
      const isFootnote = dataFootnoteRef !== undefined || dataFootnoteBackref !== undefined;
      const id = isFootnote && ids.has(footnoteTarget)
        ? footnoteTarget
        : fragmentIds(href).find((candidate) => ids.has(candidate));
      if (id) link.properties.href = `#${encodeURIComponent(id)}`;
    }

    addTableOfContents(tree, headings);
  };
}

export function readMarkdownOutline(root: HTMLElement | null): MarkdownOutlineEntry[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>('[data-markdown-heading]'), (heading) => ({
    id: heading.id,
    title: heading.dataset.markdownHeading ?? '',
    level: Number(heading.tagName.slice(1)),
    sourceOffset: heading.dataset.markdownOffset === undefined ? undefined : Number(heading.dataset.markdownOffset),
  }));
}

export function scrollToMarkdownFragment(root: HTMLElement | null, hash: string): void {
  if (!root) return;
  for (const id of fragmentIds(hash)) {
    const target = root.ownerDocument.getElementById(id);
    if (target && root.contains(target)) {
      target.scrollIntoView({ block: 'start' });
      return;
    }
  }
}
