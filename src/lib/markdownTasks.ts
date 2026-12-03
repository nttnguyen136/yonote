import type { Element, ElementContent, Root } from 'hast';
import type { VFile } from 'vfile';

declare module 'hast' {
  interface ElementData {
    taskMarkerOffset?: number;
    taskLabel?: string;
  }
}

const TASK_MARKER = /\[([ \txX])\]/;

function taskText(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  if (node.type !== 'element' || node.tagName === 'ul' || node.tagName === 'ol') return '';
  if (node.tagName === 'img') return node.properties.alt ?? '';
  return node.children.map(taskText).join('');
}

function annotateTask(item: Element, source: string): void {
  const start = item.position?.start.offset;
  const firstElement = item.children.find((child) => child.type === 'element');
  const container = firstElement?.tagName === 'p' ? firstElement : item;
  const checkbox = container.children.find((child) => child.type === 'element');
  if (start === undefined || checkbox?.tagName !== 'input' || checkbox.properties.type !== 'checkbox') return;

  // GFM positions the first text after the marker and leaves its generated input without a position.
  const contentStart = container.children.find((child) => child.position)?.position?.start.offset;
  const end = contentStart ?? item.position?.end.offset;
  if (end === undefined) return;

  const marker = TASK_MARKER.exec(source.slice(start, end));
  if (!marker || (marker[1].toLowerCase() === 'x') !== checkbox.properties.checked) return;

  const label = container.children.map(taskText).join('').replace(/\s+/g, ' ').trim();
  checkbox.data = {
    ...checkbox.data,
    taskMarkerOffset: start + marker.index,
    taskLabel: label,
  };
}

/** Attach bounded source ranges to parser-generated GFM checkboxes after sanitization. */
export function rehypeMarkdownTasks() {
  return (tree: Root, file: VFile): void => {
    const source = file.toString();
    function visit(parent: Root | Element): void {
      for (const child of parent.children) {
        if (child.type !== 'element') continue;
        if (child.tagName === 'li') annotateTask(child, source);
        visit(child);
      }
    }

    visit(tree);
  };
}

export function setMarkdownTaskChecked(source: string, offset: number, checked: boolean): string | null {
  if (!Number.isSafeInteger(offset) || offset < 0) return null;

  const marker = source.slice(offset, offset + 3);
  if (marker.length !== 3 || !TASK_MARKER.test(marker)) return null;
  if ((marker[1].toLowerCase() === 'x') === checked) return source;

  return `${source.slice(0, offset + 1)}${checked ? 'x' : ' '}${source.slice(offset + 2)}`;
}
