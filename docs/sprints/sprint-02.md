# Sprint 2 · Editor productivity

Users can discover editor actions from the shared command palette, typing `/`, and touch controls. Quick Capture creates a note or appends a bundled template to a draft. Checklists update the exact Markdown task marker. Outline navigation follows the current note. The table editor applies one reversible Markdown edit, and Find and Replace exposes keyboard and touch controls.

## Results

- `npm run typecheck`, `npm test` (10 test files), and `npm run build` passed. The build reports existing large diagram chunks and missing local Worker secrets.
- Production Chromium checks at 1,280×900 and 390×844 covered Quick Capture, bundled templates, keyboard and touchscreen commands, table insertion and editing, column alignment, escaped pipes, undo and redo, duplicate checklist labels, outline navigation, and persistence.
- Additional desktop and mobile checks covered slash completion, keyboard palette activation, aliases, Find and Replace All, and Escape. All browser checks used Private Offline Mode and observed zero API requests and page exceptions.
- User-managed templates depend on the IndexedDB follow-up. The CodeMirror editor and workspace preview still use Markdown as the source of truth.

See the issues for [commands](https://github.com/nttnguyen136/yonote/issues/34), [capture and templates](https://github.com/nttnguyen136/yonote/issues/41), [checklists](https://github.com/nttnguyen136/yonote/issues/37), [tables](https://github.com/nttnguyen136/yonote/issues/39), and [find and replace](https://github.com/nttnguyen136/yonote/issues/40).
