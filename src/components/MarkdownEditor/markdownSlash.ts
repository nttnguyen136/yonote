import { pickedCompletion } from '@codemirror/autocomplete';
import type { CompletionSource } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { Transaction } from '@codemirror/state';
import { findMarkdownActions } from './markdownCommands.ts';
import type { MarkdownAction } from './markdownCommands.ts';

const literalNodes = new Set(['CodeBlock', 'FencedCode', 'InlineCode', 'HTMLBlock', 'CommentBlock']);

export function slashCommands(actions: readonly MarkdownAction[]): CompletionSource {
  const available = actions.filter(({ slash }) => slash !== false);

  return ({ state, pos }) => {
    if (state.readOnly || state.selection.ranges.length !== 1 || !state.selection.main.empty) return null;

    const line = state.doc.lineAt(pos);
    if (pos !== line.to) return null;
    const match = /^\/([a-z0-9-]*)$/i.exec(state.sliceDoc(line.from, pos));
    if (!match) return null;

    for (let node = syntaxTree(state).resolveInner(line.from, 1); node.parent; node = node.parent) {
      if (literalNodes.has(node.name)) return null;
    }

    const matching = findMarkdownActions(available, match[1].replaceAll('-', ' '));
    if (matching.length === 0) return null;

    return {
      from: line.from,
      to: pos,
      filter: false,
      options: matching.map((action) => ({
        label: action.title,
        apply(view, completion, start, end) {
          if (view.state.readOnly) return;

          // The slash query is transient input. Undo the command without restoring the query.
          view.dispatch({
            changes: { from: start, to: end },
            selection: { anchor: start },
            annotations: [pickedCompletion.of(completion), Transaction.addToHistory.of(false)],
          });
          action.run(view);
        },
      })),
    };
  };
}
