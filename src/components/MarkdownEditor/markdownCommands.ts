import type { EditorView } from '@codemirror/view';
import type { KeyBinding } from '@codemirror/view';
import { isolateHistory, redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
export { displayShortcut } from '../../lib/displayShortcut.ts';

export interface MarkdownAction {
  label: string;
  title: string;
  shortcut?: string;
  keywords?: string;
  slash?: boolean;
  allowReadOnly?: boolean;
  run: (view: EditorView) => boolean;
}

export function findMarkdownActions(actions: readonly MarkdownAction[], query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return actions.filter(({ title, keywords }) => {
    const description = `${title} ${keywords ?? ''}`.toLowerCase();
    return terms.every((term) => description.includes(term));
  });
}

export function accessibleShortcut(shortcut: string) {
  const combo = shortcut.replaceAll('-', '+');
  return `${combo.replace('Mod', 'Control')} ${combo.replace('Mod', 'Meta')}`;
}

function replaceSelection(
  view: EditorView,
  insert: string,
  selectionStart: number,
  selectionEnd: number,
): boolean {
  const { from, to } = view.state.selection.main;

  view.dispatch({
    changes: { from, to, insert },
    selection: {
      anchor: from + selectionStart,
      head: from + selectionEnd,
    },
    scrollIntoView: true,
    annotations: isolateHistory.of('full'),
  });
  view.focus();
  return true;
}

function wrapSelection(
  before: string,
  after: string,
  placeholder: string,
): (view: EditorView) => boolean {
  return (view) => {
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    const content = selected || placeholder;
    const insert = `${before}${content}${after}`;

    return replaceSelection(
      view,
      insert,
      before.length,
      before.length + content.length,
    );
  };
}

function prefixSelectedLines(
  prefix: string,
  placeholder: string,
): (view: EditorView) => boolean {
  return (view) => {
    const { from, to } = view.state.selection.main;
    const firstLine = view.state.doc.lineAt(from);
    const lastLine = view.state.doc.lineAt(from < to ? to - 1 : to);
    const selected = view.state.sliceDoc(firstLine.from, lastLine.to) || placeholder;
    const insert = selected
      .split('\n')
      .map((line) => `${prefix}${line}`)
      .join('\n');

    view.dispatch({
      changes: {
        from: firstLine.from,
        to: lastLine.to,
        insert,
      },
      selection: {
        anchor: firstLine.from,
        head: firstLine.from + insert.length,
      },
      scrollIntoView: true,
      annotations: isolateHistory.of('full'),
    });
    view.focus();
    return true;
  };
}

function insertBlock(language: string, source: string): (view: EditorView) => boolean {
  return (view) => {
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    const content = selected || source;
    const insert = `\`\`\`${language}\n${content}\n\`\`\``;
    const contentOffset = language.length + 4;

    return replaceSelection(
      view,
      insert,
      contentOffset,
      contentOffset + content.length,
    );
  };
}

function insertDisplayMath(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const source = view.state.sliceDoc(from, to) || 'E = mc^2';
  const prefix = from === 0 || view.state.sliceDoc(Math.max(0, from - 2), from).endsWith('\n\n')
    ? ''
    : view.state.sliceDoc(from - 1, from) === '\n' ? '\n' : '\n\n';
  const suffix = to === view.state.doc.length || view.state.sliceDoc(to, to + 2).startsWith('\n\n')
    ? ''
    : view.state.sliceDoc(to, to + 1) === '\n' ? '\n' : '\n\n';
  const offset = prefix.length + 3;
  return replaceSelection(view, `${prefix}$$\n${source}\n$$${suffix}`, offset, offset + source.length);
}

function focusAfterHistoryCommand(command: MarkdownAction['run']): MarkdownAction['run'] {
  return (view) => {
    const changed = command(view);
    if (!view.hasFocus) view.focus();
    return changed;
  };
}

export const markdownActions: MarkdownAction[] = [
  {
    label: 'Find',
    title: 'Find and replace',
    shortcut: 'Mod-f',
    keywords: 'search',
    slash: false,
    allowReadOnly: true,
    run: openSearchPanel,
  },
  {
    label: '↶',
    title: 'Undo',
    shortcut: 'Mod-z',
    slash: false,
    run: focusAfterHistoryCommand(undo),
  },
  {
    label: '↷',
    title: 'Redo',
    shortcut: 'Mod-Shift-z',
    slash: false,
    run: focusAfterHistoryCommand(redo),
  },
  {
    label: 'H1',
    title: 'Heading 1',
    shortcut: 'Mod-Alt-1',
    run: prefixSelectedLines('# ', 'Heading'),
  },
  {
    label: 'H2',
    title: 'Heading 2',
    shortcut: 'Mod-Alt-2',
    run: prefixSelectedLines('## ', 'Heading'),
  },
  {
    label: 'H3',
    title: 'Heading 3',
    shortcut: 'Mod-Alt-3',
    run: prefixSelectedLines('### ', 'Heading'),
  },
  {
    label: 'B',
    title: 'Bold',
    shortcut: 'Mod-b',
    keywords: 'strong',
    run: wrapSelection('**', '**', 'bold text'),
  },
  {
    label: 'I',
    title: 'Italic',
    shortcut: 'Mod-i',
    keywords: 'emphasis',
    run: wrapSelection('*', '*', 'italic text'),
  },
  {
    label: '</>',
    title: 'Inline code',
    shortcut: 'Mod-`',
    run: wrapSelection('`', '`', 'code'),
  },
  {
    label: 'Link',
    title: 'Insert link',
    shortcut: 'Mod-k',
    run: (view) => {
      const { from, to } = view.state.selection.main;
      const selected = view.state.sliceDoc(from, to) || 'link text';
      const insert = `[${selected}](https://)`;
      const urlStart = selected.length + 3;

      return replaceSelection(
        view,
        insert,
        urlStart,
        urlStart + 'https://'.length,
      );
    },
  },
  {
    label: 'Quote',
    title: 'Block quote',
    run: prefixSelectedLines('> ', 'Quote'),
  },
  {
    label: 'List',
    title: 'Bullet list',
    shortcut: 'Mod-Shift-8',
    run: prefixSelectedLines('- ', 'List item'),
  },
  {
    label: '1.',
    title: 'Numbered list',
    shortcut: 'Mod-Shift-7',
    run: prefixSelectedLines('1. ', 'List item'),
  },
  {
    label: 'Block',
    title: 'Code block',
    run: insertBlock('', 'code'),
  },
  {
    label: '—',
    title: 'Horizontal rule',
    run: (view) => replaceSelection(view, '\n---\n', 5, 5),
  },
  {
    label: 'Task',
    title: 'Task list',
    keywords: 'checkbox checklist',
    run: prefixSelectedLines('- [ ] ', 'Task'),
  },
  {
    label: 'ƒ(x)',
    title: 'Insert inline math',
    keywords: 'latex equation formula',
    run: wrapSelection('$', '$', 'x^2'),
  },
  {
    label: 'Σ',
    title: 'Insert display math',
    keywords: 'latex equation formula block',
    run: insertDisplayMath,
  },
  {
    label: 'Mermaid',
    title: 'Insert Mermaid block',
    run: insertBlock('mermaid', 'flowchart LR\n  A --> B'),
  },
  {
    label: 'PlantUML',
    title: 'Insert PlantUML block',
    run: insertBlock('plantuml', '@startuml\nA -> B\n@enduml'),
  },
];

export const markdownKeymap: KeyBinding[] = markdownActions
  .filter((action): action is MarkdownAction & { shortcut: string } => Boolean(action.shortcut))
  .map((action) => ({
    key: action.shortcut,
    run: (view) => (action.allowReadOnly || !view.state.readOnly) && action.run(view),
    preventDefault: true,
  }));
