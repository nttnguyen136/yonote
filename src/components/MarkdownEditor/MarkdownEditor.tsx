import { useEffect, useMemo, useRef, useState } from 'react';
import { basicSetup } from 'codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { closeSearchPanel, search } from '@codemirror/search';
import { Annotation, Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderExtension } from '@codemirror/view';
import { MarkdownCommandPalette } from './MarkdownCommandPalette';
import { MarkdownTableEditor, createMarkdownTableSession } from './MarkdownTableEditor';
import type { MarkdownTableSession } from './MarkdownTableEditor';
import { accessibleShortcut, displayShortcut, markdownActions, markdownKeymap } from './markdownCommands';
import type { MarkdownAction } from './markdownCommands';
import { slashCommands } from './markdownSlash';
import { yonoteEditorTheme } from './markdownTheme';
import './markdown-editor.css';

const externalDocumentUpdate = Annotation.define<boolean>();
const markdownSupport = markdown({ base: markdownLanguage });
const paletteShortcut = 'Mod-Shift-p';

export interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  theme: 'light' | 'dark';
  placeholder?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
}

export function MarkdownEditor({
  value,
  onChange,
  theme,
  placeholder = 'Start writing Markdown…',
  autoFocus = false,
  readOnly = false,
}: MarkdownEditorProps) {
  const [narrowToolbar, setNarrowToolbar] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 390);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tableSession, setTableSession] = useState<MarkdownTableSession | null>(null);
  const actions = useMemo<MarkdownAction[]>(() => {
    const [findAction, ...formatting] = markdownActions;
    return [findAction, {
      label: 'Table',
      title: 'Markdown table',
      keywords: 'grid rows columns',
      run: (view) => {
        setTableSession(createMarkdownTableSession(view));
        return true;
      },
    }, ...formatting];
  }, []);
  const hostRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDetailsElement>(null);
  const moreSummaryRef = useRef<HTMLElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const editableCompartment = useRef(new Compartment()).current;
  const placeholderCompartment = useRef(new Compartment()).current;

  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const observer = new ResizeObserver(([entry]) => setNarrowToolbar(entry.contentRect.width <= 390));
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function closeAddMenuOutside(event: PointerEvent) {
      const menu = moreMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.removeAttribute('open');
      }
    }
    document.addEventListener('pointerdown', closeAddMenuOutside);
    return () => document.removeEventListener('pointerdown', closeAddMenuOutside);
  }, []);

  const primaryTitles = narrowToolbar
    ? ['Bold', 'Italic', 'Heading 1', 'Heading 2', 'Insert link', 'Bullet list']
    : ['Bold', 'Italic', 'Heading 1', 'Heading 2', 'Insert link', 'Bullet list', 'Inline code'];
  const primaryActions = actions.filter(({ title }) => primaryTitles.includes(title));
  const moreActions = actions.filter((action) => !primaryActions.includes(action));

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        markdownSupport,
        markdownSupport.language.data.of({ autocomplete: slashCommands(actions) }),
        search({ top: true }),
        EditorView.lineWrapping,
        editableCompartment.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        EditorView.contentAttributes.of({
          'aria-label': 'Markdown content',
          'aria-multiline': 'true',
          spellcheck: 'true',
        }),
        placeholderCompartment.of(placeholderExtension(placeholder)),
        keymap.of([
          {
            key: paletteShortcut,
            run: () => {
              setPaletteOpen(true);
              return true;
            },
            preventDefault: true,
          },
          ...markdownKeymap,
        ]),
        yonoteEditorTheme,
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;

          const isExternal = update.transactions.some(
            (transaction) => transaction.annotation(externalDocumentUpdate) === true,
          );

          if (!isExternal) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: host,
    });

    viewRef.current = view;
    if (autoFocus) view.focus();

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The editor is intentionally created once. Props are synchronized below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const currentValue = view.state.doc.toString();
    if (currentValue === value) return;

    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: value,
      },
      selection: { anchor: 0 },
      scrollIntoView: true,
      annotations: externalDocumentUpdate.of(true),
    });
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    closeSearchPanel(view);
    view.dispatch({
      effects: editableCompartment.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [editableCompartment, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: placeholderCompartment.reconfigure(placeholderExtension(placeholder)) });
  }, [placeholder, placeholderCompartment]);

  useEffect(() => {
    hostRef.current?.setAttribute('data-editor-theme', theme);
  }, [theme]);

  function runAction(action: MarkdownAction) {
    const view = viewRef.current;
    if (view && (!view.state.readOnly || action.allowReadOnly)) action.run(view);
  }

  return (
    <div className="markdown-editor-shell" data-editor-theme={theme}>
      <div ref={toolbarRef} className="markdown-editor-toolbar" role="toolbar" aria-label="Markdown formatting">
        {primaryActions.map((action) => (
          <button
            key={action.title}
            type="button"
            title={`${action.title}${action.shortcut ? ` (${displayShortcut(action.shortcut)})` : ''}`}
            aria-label={action.title}
            aria-keyshortcuts={action.shortcut ? accessibleShortcut(action.shortcut) : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runAction(action)}
            disabled={readOnly && !action.allowReadOnly}
          >
            {action.label}
          </button>
        ))}
        <details
          ref={moreMenuRef}
          className="markdown-toolbar-more"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !moreMenuRef.current?.open) return;
            event.preventDefault();
            moreMenuRef.current.removeAttribute('open');
            moreSummaryRef.current?.focus();
          }}
        >
          <summary ref={moreSummaryRef} aria-label="Add formatting and editing actions" title="Add formatting and editing actions"><span aria-hidden="true">+</span><span className="markdown-toolbar-add-label">Add</span><span className="markdown-toolbar-add-chevron" aria-hidden="true">⌄</span></summary>
          <div className="markdown-toolbar-menu">
            <button
              className="markdown-toolbar-menu-close"
              type="button"
              aria-label="Close Add menu"
              title="Close Add menu"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                moreMenuRef.current?.removeAttribute('open');
                moreSummaryRef.current?.focus();
              }}
            >
              Close <span aria-hidden="true">×</span>
            </button>
            <button
              type="button"
              aria-label="Open command palette"
              aria-haspopup="dialog"
              aria-keyshortcuts={accessibleShortcut(paletteShortcut)}
              title={`Command palette (${displayShortcut(paletteShortcut)})`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                moreMenuRef.current?.removeAttribute('open');
                moreSummaryRef.current?.focus();
                setPaletteOpen(true);
              }}
            >
              <span>Command palette</span><kbd>{displayShortcut(paletteShortcut)}</kbd>
            </button>
            {moreActions.map((action) => (
              <button
                key={action.title}
                type="button"
                title={`${action.title}${action.shortcut ? ` (${displayShortcut(action.shortcut)})` : ''}`}
                aria-label={action.title}
                aria-keyshortcuts={action.shortcut ? accessibleShortcut(action.shortcut) : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  runAction(action);
                  moreMenuRef.current?.removeAttribute('open');
                  moreSummaryRef.current?.focus();
                }}
                disabled={readOnly && !action.allowReadOnly}
              >
                <span>{action.title}</span>
                {action.shortcut && <kbd>{displayShortcut(action.shortcut)}</kbd>}
              </button>
            ))}
          </div>
        </details>
      </div>
      <div ref={hostRef} className="markdown-editor-host" />
      {paletteOpen && (
        <MarkdownCommandPalette
          actions={readOnly ? actions.filter(({ allowReadOnly }) => allowReadOnly) : actions}
          onClose={() => setPaletteOpen(false)}
          onRun={(action) => {
            setPaletteOpen(false);
            runAction(action);
          }}
        />
      )}
      {tableSession && <MarkdownTableEditor session={tableSession} onClose={() => setTableSession(null)} />}
    </div>
  );
}
