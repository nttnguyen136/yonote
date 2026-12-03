import { ensureSyntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

export type TableAlignment = 'default' | 'left' | 'center' | 'right';

export interface MarkdownTable {
  headers: string[];
  alignments: TableAlignment[];
  rows: string[][];
}

export const MAX_TABLE_COLUMNS = 12;
export const MAX_TABLE_ROWS = 50;

export interface MarkdownTableTarget {
  table: MarkdownTable;
  from: number;
  to: number;
  linePrefix: string;
  before: string;
  after: string;
  existing: boolean;
}

function splitTableRow(source: string): string[] {
  const text = source.trim();
  const cells: string[] = [];
  let escaped = false;
  let start = 0;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '|' && !escaped) {
      if (index !== 0) cells.push(text.slice(start, index).trim());
      start = index + 1;
    }
    escaped = character === '\\' && !escaped;
  }

  if (start < text.length || !text.length) cells.push(text.slice(start).trim());
  return cells;
}

export function parseMarkdownTable(header: string, delimiter: string, body: string[]): MarkdownTable | null {
  const headers = splitTableRow(header);
  const markers = splitTableRow(delimiter);
  if (!headers.length || headers.length !== markers.length || markers.some((cell) => !/^:?-+:?$/.test(cell))) {
    return null;
  }

  const rows = body.map(splitTableRow);
  if (rows.some((row) => row.length > headers.length)) return null;

  return {
    headers,
    alignments: markers.map((cell) => {
      if (cell.startsWith(':')) return cell.endsWith(':') ? 'center' : 'left';
      return cell.endsWith(':') ? 'right' : 'default';
    }),
    rows: rows.map((row) => headers.map((_, index) => row[index] ?? '')),
  };
}

const ALIGNMENT_MARKER: Record<TableAlignment, string> = {
  default: '---',
  left: ':---',
  center: ':---:',
  right: '---:',
};

function escapeTableCell(source: string): string {
  const text = source.trim().replace(/\r\n?|\n/g, ' ');
  let escaped = false;
  let result = '';

  for (const character of text) {
    if (character === '|' && !escaped) result += '\\';
    result += character;
    escaped = character === '\\' && !escaped;
  }

  return result;
}

export function formatMarkdownTable(table: MarkdownTable, linePrefix = ''): string {
  const row = (cells: string[]) => `| ${cells.map(escapeTableCell).join(' | ')} |`;
  return [row(table.headers), row(table.alignments.map((value) => ALIGNMENT_MARKER[value])), ...table.rows.map(row)]
    .join(`\n${linePrefix}`);
}

/** Locate a GFM table or a safe insertion point without changing the document. */
export function findMarkdownTableTarget(state: EditorState): MarkdownTableTarget | string {
  const tree = ensureSyntaxTree(state, state.doc.length, 50);
  if (!tree) return 'The editor is still parsing this note. Close the table editor and try again.';

  const { from, to } = state.selection.main;
  const endLine = state.doc.lineAt(to);
  const endAtLineBreak = from < to && to === endLine.from;
  const scanPosition = endAtLineBreak ? to - 1 : to;
  let node = tree.resolve(scanPosition, !endAtLineBreak && to === endLine.from ? 1 : -1);
  let blockEnd = to;

  while (node.parent) {
    if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
      return 'Move the cursor outside the code block to insert a table.';
    }

    if (node.name === 'Table' && from >= state.doc.lineAt(node.from).from) {
      const header = node.getChild('TableHeader');
      const delimiter = node.getChild('TableDelimiter');
      if (!header || !delimiter) break;

      const table = parseMarkdownTable(
        state.sliceDoc(header.from, header.to),
        state.sliceDoc(delimiter.from, delimiter.to),
        node.getChildren('TableRow').map((row) => state.sliceDoc(row.from, row.to)),
      );

      if (!table) return 'This table has source cells beyond its header. Adjust it in Markdown to open the table editor.';
      if (table.headers.length > MAX_TABLE_COLUMNS || table.rows.length > MAX_TABLE_ROWS) {
        return `This table exceeds the editor’s ${MAX_TABLE_COLUMNS}-column or ${MAX_TABLE_ROWS}-row limit. Edit it in Markdown.`;
      }

      return {
        table,
        from: node.from,
        to: node.to,
        linePrefix: state.sliceDoc(state.doc.lineAt(delimiter.from).from, delimiter.from),
        before: '',
        after: '',
        existing: true,
      };
    }

    blockEnd = Math.max(blockEnd, node.to);
    node = node.parent;
  }

  const line = state.doc.lineAt(blockEnd);
  const insertAt = line.text.trim() ? line.to : line.from;
  const left = state.sliceDoc(Math.max(0, insertAt - 2), insertAt);
  const right = state.sliceDoc(insertAt, Math.min(state.doc.length, insertAt + 2));
  const before = insertAt === 0 || left.endsWith('\n\n') ? '' : left.endsWith('\n') ? '\n' : '\n\n';
  const after = insertAt === state.doc.length || right.startsWith('\n\n') ? '' : right.startsWith('\n') ? '\n' : '\n\n';

  return {
    table: { headers: ['Column 1', 'Column 2'], alignments: ['default', 'default'], rows: [['', '']] },
    from: insertAt,
    to: insertAt,
    linePrefix: '',
    before,
    after,
    existing: false,
  };
}
