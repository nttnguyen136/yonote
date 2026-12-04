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

function addClassName(element: Element, className: string): void {
  const value = element.properties.className;
  const classes = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  if (!classes.includes(className)) element.properties.className = [...classes, className];
}

function annotateTask(item: Element, source: string, parent: Root | Element): void {
  const start = item.position?.start.offset;
  const firstElement = item.children.find((child) => child.type === 'element');
  const container = firstElement?.tagName === 'p' ? firstElement : item;
  const checkbox = container.children.find((child) => child.type === 'element');
  if (start === undefined) return;

  if (checkbox?.tagName !== 'input' || checkbox.properties.type !== 'checkbox') {
    const emptyMarker = container.children.find((child) => child.type === 'text' && /^\s*\[[ \txX]\]\s*$/.test(child.value));
    const end = item.position?.end.offset;
    if (!emptyMarker || end === undefined) return;

    const marker = TASK_MARKER.exec(source.slice(start, end));
    if (!marker) return;
    const checked = marker[1].toLowerCase() === 'x';
    const input: Element = {
      type: 'element',
      tagName: 'input',
      properties: { type: 'checkbox', checked, disabled: true },
      children: [],
      position: emptyMarker.position,
      data: { taskMarkerOffset: start + marker.index, taskLabel: 'Task' },
    };
    const markerIndex = container.children.indexOf(emptyMarker);
    if (markerIndex < 0) return;
    container.children.splice(markerIndex, 1, input);
    addClassName(item, 'task-list-item');
    if (parent.type === 'element' && (parent.tagName === 'ul' || parent.tagName === 'ol')) {
      addClassName(parent, 'contains-task-list');
    }
    return;
  }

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
        if (child.tagName === 'li') annotateTask(child, source, parent);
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
