import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChangeEvent,
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react';
import type { ThemePreference } from '../lib/types';
import { DiagramViewport } from './DiagramViewport';
import { MermaidBlock } from './MermaidBlock';
import { ThemeSelect } from './ThemeSelect';
import { PlantUmlBlock } from './PlantUmlBlock';
import { DEFAULT_LIVE_MERMAID_SOURCE, DEFAULT_LIVE_UML_SOURCE } from '../lib/diagramDefaults';
import { DiagramEditor } from './DiagramEditor/DiagramEditor';
import './live-uml-workspace.css';

export type DiagramLanguage = 'plantuml' | 'mermaid';

interface DiagramTemplate {
  label: string;
  source: string;
}

const PLANTUML_TEMPLATES: Record<string, DiagramTemplate> = {
  sequence: {
    label: 'Sequence',
    source: `@startuml
title Request flow

actor User
participant Browser
participant Worker
database D1

User -> Browser: Create note
Browser -> Worker: POST /api/notes
Worker -> D1: INSERT
D1 --> Worker: Success
Worker --> Browser: Note JSON
Browser --> User: Updated UI
@enduml`,
  },
  component: {
    label: 'Component',
    source: `@startuml
title YONOTE Architecture

package "Browser / PWA" {
  [React UI] as UI
  [Markdown Preview] as Markdown
  [Local PlantUML] as UML
  [Service Worker] as SW
}

cloud "Cloudflare" {
  [Worker API] as API
  database "D1" as DB
}

UI --> Markdown
UI --> UML
UI --> API : Online notes
API --> DB
SW ..> UI : Offline app shell
@enduml`,
  },
  class: {
    label: 'Class',
    source: `@startuml
title Note model

class Note {
  +id: string
  +title: string
  +content: string
  +isPinned: boolean
  +version: number
}

class NoteRepository {
  +list(): Note[]
  +create(): Note
  +update(note: Note): Note
  +delete(id: string): void
}

NoteRepository --> Note
@enduml`,
  },
  activity: {
    label: 'Activity',
    source: `@startuml
title Private offline flow

start
:Open Private Offline Mode;
:Switch to Live Diagram;
:Edit PlantUML source;
:Render locally in browser;

if (Export?) then (yes)
  :Download .puml or .svg;
else (no)
  :Keep source in memory;
endif

:Close or reload;
:Memory is cleared;
stop
@enduml`,
  },
};

const MERMAID_TEMPLATES: Record<string, DiagramTemplate> = {
  flowchart: {
    label: 'Flowchart',
    source: `flowchart TD
  Start([Start]) --> Edit[Edit Mermaid source]
  Edit --> Render[Render locally]
  Render --> Valid{Valid syntax?}
  Valid -- Yes --> Preview[Show SVG preview]
  Valid -- No --> Error[Show error]
  Preview --> Export[Export .mmd or .svg]`,
  },
  sequence: {
    label: 'Sequence',
    source: `sequenceDiagram
  actor User
  participant App as YONOTE PWA
  participant Mermaid as Local Mermaid

  User->>App: Edit diagram source
  App->>Mermaid: Render in browser
  Mermaid-->>App: SVG
  App-->>User: Live preview`,
  },
  class: {
    label: 'Class',
    source: `classDiagram
  class Note {
    +string id
    +string title
    +string content
    +boolean isPinned
    +number version
  }

  class NoteRepository {
    +list() List~Note~
    +create() Note
    +update(Note note) Note
    +delete(string id)
  }

  NoteRepository --> Note`,
  },
  state: {
    label: 'State',
    source: `stateDiagram-v2
  [*] --> Locked
  Locked --> Online: Enter access key
  Locked --> OfflineNotes: Open Private Offline Mode
  OfflineNotes --> LiveDiagram: Open Live Diagram
  LiveDiagram --> OfflineNotes: Offline Notes
  Online --> Locked: Lock
  OfflineNotes --> Locked: Exit
  LiveDiagram --> Locked: Exit`,
  },
};

type MobileView = 'editor' | 'preview';

const DEFAULT_EDITOR_RATIO = 42;
const MIN_EDITOR_RATIO = 24;
const MAX_EDITOR_RATIO = 72;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

interface LiveUmlWorkspaceProps {
  workspaceMode?: 'offline' | 'online';
  plantUmlSource: string;
  onPlantUmlSourceChange: (source: string) => void;
  mermaidSource: string;
  onMermaidSourceChange: (source: string) => void;
  theme: 'light' | 'dark';
  themePreference: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  onClose: () => void;
  onExit: () => void;
  storageNotice?: ReactNode;
  workspaceNotice?: ReactNode;
  savingLocally?: boolean;
  canInstall: boolean;
  onInstall: () => Promise<void>;
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'diagram';
}

function downloadBlob(content: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function defaultName(language: DiagramLanguage): string {
  return language === 'plantuml' ? 'plantuml-diagram' : 'mermaid-diagram';
}

export function LiveUmlWorkspace({
  workspaceMode = 'offline',
  plantUmlSource,
  onPlantUmlSourceChange,
  mermaidSource,
  onMermaidSourceChange,
  theme,
  themePreference,
  onThemeChange,
  onClose,
  onExit,
  storageNotice,
  workspaceNotice,
  savingLocally,
  canInstall,
  onInstall,
}: LiveUmlWorkspaceProps) {
  const isCloudWorkspace = workspaceMode === 'online';
  const [language, setLanguage] = useState<DiagramLanguage>('plantuml');
  const [names, setNames] = useState<Record<DiagramLanguage, string>>({
    plantuml: defaultName('plantuml'),
    mermaid: defaultName('mermaid'),
  });
  const [renderSource, setRenderSource] = useState(plantUmlSource);
  const [renderedSvg, setRenderedSvg] = useState('');
  const [renderVersion, setRenderVersion] = useState(0);
  const [renderError, setRenderError] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [mobileView, setMobileView] = useState<MobileView>('editor');
  const [editorRatio, setEditorRatio] = useState(DEFAULT_EDITOR_RATIO);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const actionMenuRef = useRef<HTMLDetailsElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);

  const source = language === 'plantuml' ? plantUmlSource : mermaidSource;
  const onSourceChange = language === 'plantuml' ? onPlantUmlSourceChange : onMermaidSourceChange;
  const defaultSource = language === 'plantuml' ? DEFAULT_LIVE_UML_SOURCE : DEFAULT_LIVE_MERMAID_SOURCE;
  const templates = language === 'plantuml' ? PLANTUML_TEMPLATES : MERMAID_TEMPLATES;
  const name = names[language];
  const languageLabel = language === 'plantuml' ? 'PlantUML' : 'Mermaid';
  const sourceExtension = language === 'plantuml' ? 'puml' : 'mmd';

  function handleRendered(svg: string) {
    setRenderedSvg(svg);
    setRenderVersion((version) => version + 1);
    setRenderError('');
  }

  useEffect(() => {
    setRenderedSvg('');
    setRenderError('');
    setRenderSource('');
    const timer = window.setTimeout(() => setRenderSource(source), 400);
    return () => window.clearTimeout(timer);
  }, [language, source]);

  useEffect(() => {
    setRenderedSvg('');
    setRenderError('');
  }, [renderSource, theme]);

  const lines = useMemo(() => source.split(/\r?\n/).length, [source]);
  const characters = source.length;
  const previewStatus = renderError
    ? 'Render error'
    : !renderSource || renderSource !== source
      ? 'Waiting for changes…'
      : renderedSvg
        ? 'Up to date'
        : 'Rendering…';

  function setCurrentName(value: string) {
    setNames((current) => ({ ...current, [language]: value }));
  }

  function closeActionMenu() {
    actionMenuRef.current?.removeAttribute('open');
  }

  function changeLanguage(nextLanguage: DiagramLanguage) {
    setLanguage(nextLanguage);
    setMobileView('editor');
    setRenderedSvg('');
    setRenderError('');
  }

  function applyTemplate(key: string) {
    const template = templates[key];
    if (!template) return;
    if (source !== defaultSource && !window.confirm(`Replace the current source with the ${template.label} template?`)) {
      return;
    }
    onSourceChange(template.source);
    setCurrentName(`${key}-diagram`);
    setMobileView('editor');
  }

  async function copySource() {
    closeActionMenu();
    try {
      await navigator.clipboard.writeText(source);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('error');
      window.setTimeout(() => setCopyState('idle'), 1500);
    }
  }

  function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 500_000) {
      window.alert('Diagram source files are limited to 500 KB.');
      return;
    }

    const importedLanguage: DiagramLanguage = /\.(?:mmd|mermaid)$/i.test(file.name)
      ? 'mermaid'
      : /\.(?:puml|plantuml)$/i.test(file.name)
        ? 'plantuml'
        : language;

    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result !== 'string') return;
      if (importedLanguage === 'plantuml') onPlantUmlSourceChange(reader.result);
      else onMermaidSourceChange(reader.result);
      setNames((current) => ({
        ...current,
        [importedLanguage]: file.name.replace(/\.(?:puml|plantuml|mmd|mermaid|txt)$/i, '') || defaultName(importedLanguage),
      }));
      setLanguage(importedLanguage);
      setMobileView('editor');
    });
    reader.addEventListener('error', () => window.alert('Unable to read the selected file.'));
    reader.readAsText(file);
  }

  function reset() {
    if (source !== defaultSource && !window.confirm(`Reset the current ${languageLabel} source? Unsaved content will be lost.`)) return;
    onSourceChange(defaultSource);
    setCurrentName(defaultName(language));
    setRenderedSvg('');
    setRenderError('');
  }

  function startPanelResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || window.matchMedia('(max-width: 1023px)').matches) return;
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const rect = workspace.getBoundingClientRect();

    function update(clientX: number) {
      const ratio = ((clientX - rect.left) / rect.width) * 100;
      setEditorRatio(clamp(ratio, MIN_EDITOR_RATIO, MAX_EDITOR_RATIO));
    }

    function finish() {
      document.body.classList.remove('yonote-resizing');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    }

    function move(pointerEvent: PointerEvent) {
      update(pointerEvent.clientX);
    }

    event.preventDefault();
    document.body.classList.add('yonote-resizing');
    update(event.clientX);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function handlePanelResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    let nextRatio: number | null = null;
    if (event.key === 'ArrowLeft') nextRatio = editorRatio - 2;
    if (event.key === 'ArrowRight') nextRatio = editorRatio + 2;
    if (event.key === 'Home') nextRatio = MIN_EDITOR_RATIO;
    if (event.key === 'End') nextRatio = MAX_EDITOR_RATIO;
    if (nextRatio === null) return;
    event.preventDefault();
    setEditorRatio(clamp(nextRatio, MIN_EDITOR_RATIO, MAX_EDITOR_RATIO));
  }

  return (
    <main className="live-uml-shell">
      <header className="topbar live-uml-topbar">
        <div className="brand">
          <span>Y</span>
          <div className="brand-copy">
            <strong>YONOTE</strong>
            <small>{isCloudWorkspace ? 'Cloud workspace' : 'Private workspace'}</small>
          </div>
        </div>

        <div className="topbar-context">
          <nav className="workspace-switcher" aria-label={isCloudWorkspace ? 'Cloud workspace tools' : 'Private workspace tools'}>
            <button type="button" onClick={onClose}>{isCloudWorkspace ? 'Cloud notes' : 'Offline Notes'}</button>
            <button type="button" className="active" aria-current="page">Live Diagram</button>
          </nav>
        </div>

        <nav className="live-uml-mobile-tabs" aria-label="Live Diagram views">
          <button type="button" onClick={onClose}>{isCloudWorkspace ? 'Cloud notes' : 'Notes'}</button>
          <button type="button" className={mobileView === 'editor' ? 'active' : ''} aria-current={mobileView === 'editor' ? 'page' : undefined} onClick={() => setMobileView('editor')}>Source</button>
          <button type="button" className={mobileView === 'preview' ? 'active' : ''} aria-current={mobileView === 'preview' ? 'page' : undefined} onClick={() => setMobileView('preview')}>Preview</button>
        </nav>

        <div className="topbar-actions">
          {canInstall && <button className="ghost-button quiet" type="button" onClick={() => void onInstall()}>Install</button>}
          <ThemeSelect compact value={themePreference} onChange={onThemeChange} />
          <button className="ghost-button" type="button" onClick={onExit}>{isCloudWorkspace ? 'Lock' : 'Exit'}</button>
        </div>
      </header>

      <div className={`offline-banner live-uml-banner ${isCloudWorkspace ? 'cloud-diagram-banner' : ''}`}>
        <span className="offline-banner-icon" aria-hidden="true">◎</span>
        {isCloudWorkspace ? (
          <span><strong>Session-only diagram</strong> · Source stays in this tab, is not saved to a note or sent to the Cloud API, and renders locally.</span>
        ) : (
          <span><strong>Local rendering</strong> · Source is saved locally in this browser and never reaches an API or D1.</span>
        )}
        {!isCloudWorkspace && savingLocally && <span role="status">Saving…</span>}
      </div>
      {!isCloudWorkspace && storageNotice}
      {workspaceNotice}

      <section className="live-uml-toolbar" aria-label="Diagram controls">
        <nav className="live-diagram-language-tabs" aria-label="Diagram language">
          <button
            type="button"
            className={language === 'plantuml' ? 'active' : ''}
            aria-pressed={language === 'plantuml'}
            title="PlantUML — architecture and UML diagrams"
            onClick={() => changeLanguage('plantuml')}
          >
            <span>PlantUML</span>
          </button>
          <button
            type="button"
            className={language === 'mermaid' ? 'active' : ''}
            aria-pressed={language === 'mermaid'}
            title="Mermaid — flows and lightweight diagrams"
            onClick={() => changeLanguage('mermaid')}
          >
            <span>Mermaid</span>
          </button>
        </nav>
        <div className="live-uml-fields">
          <label className="live-uml-name">
            <span className="visually-hidden">Name</span>
            <input value={name} maxLength={120} onChange={(event: ChangeEvent<HTMLInputElement>) => setCurrentName(event.target.value)} aria-label="Diagram name" />
          </label>

          <label className="live-uml-template">
            <span className="visually-hidden">Template</span>
            <select key={language} defaultValue="" title={`Choose a ${languageLabel} template`} onChange={(event: ChangeEvent<HTMLSelectElement>) => {
              if (!event.target.value) return;
              applyTemplate(event.target.value);
              event.target.value = '';
            }} aria-label={`${languageLabel} template`}>
              <option value="" disabled>Choose {languageLabel} template…</option>
              {Object.entries(templates).map(([key, template]) => (
                <option key={key} value={key}>{template.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="live-uml-actions" aria-label="Diagram actions">
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            tabIndex={-1}
            aria-hidden="true"
            accept=".puml,.plantuml,.mmd,.mermaid,.txt,text/plain"
            onChange={importFile}
          />
          <button
            className="primary-button compact"
            type="button"
            disabled={!renderedSvg || Boolean(renderError)}
            onClick={() => downloadBlob(renderedSvg, 'image/svg+xml;charset=utf-8', `${safeFilename(name)}.svg`)}
          >
            Export SVG
          </button>
          <details ref={actionMenuRef} className="live-uml-more">
            <summary className="ghost-button">More</summary>
            <div className="live-uml-action-menu">
              <button className="ghost-button" type="button" onClick={() => {
                closeActionMenu();
                fileInputRef.current?.click();
              }} aria-label="Import diagram source file" title="Import a PlantUML or Mermaid source file">Import file</button>
              <button className="ghost-button" type="button" onClick={() => void copySource()}>
                {copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Copy failed' : 'Copy source'}
              </button>
              <button className="ghost-button" type="button" onClick={() => {
                closeActionMenu();
                downloadBlob(source, 'text/plain;charset=utf-8', `${safeFilename(name)}.${sourceExtension}`);
              }}>
                Export .{sourceExtension}
              </button>
              <button className="ghost-button danger" type="button" onClick={() => {
                closeActionMenu();
                reset();
              }}>Reset source</button>
            </div>
          </details>
        </div>
      </section>

      <section
        ref={workspaceRef}
        className="live-uml-workspace"
        style={{ '--live-editor-ratio': editorRatio } as CSSProperties}
      >
        <div className={`live-uml-editor-panel ${mobileView === 'editor' ? 'mobile-active' : ''}`}>
          <div className="panel-heading live-uml-panel-heading">
            <strong>{languageLabel} source</strong>
            <span>{lines} lines · {characters} characters</span>
          </div>
          <DiagramEditor
            key={language}
            language={language}
            value={source}
            onChange={onSourceChange}
            theme={theme}
          />
        </div>

        <div
          className="live-uml-resizer"
          role="separator"
          tabIndex={0}
          aria-label="Resize diagram source and preview"
          aria-orientation="vertical"
          aria-valuemin={MIN_EDITOR_RATIO}
          aria-valuemax={MAX_EDITOR_RATIO}
          aria-valuenow={Math.round(editorRatio)}
          aria-valuetext={`Source ${Math.round(editorRatio)}%, preview ${Math.round(100 - editorRatio)}%`}
          title="Drag to resize. Double-click to reset."
          onPointerDown={startPanelResize}
          onKeyDown={handlePanelResizeKeyDown}
          onDoubleClick={() => setEditorRatio(DEFAULT_EDITOR_RATIO)}
        >
          <span aria-hidden="true" />
        </div>

        <div className={`live-uml-preview-panel ${mobileView === 'preview' ? 'mobile-active' : ''}`}>
          <div className="panel-heading live-uml-panel-heading">
            <strong>Live preview · {languageLabel}</strong>
            <span className={renderError ? 'preview-status error' : 'preview-status'}>{previewStatus}</span>
          </div>
          <div className="live-uml-preview-canvas">
            {renderSource.trim() ? (
              <DiagramViewport key={language} fitKey={renderVersion}>
                {language === 'plantuml' ? (
                  <PlantUmlBlock
                    source={renderSource}
                    theme={theme}
                    onRendered={handleRendered}
                    onError={(message) => {
                      setRenderedSvg('');
                      setRenderError(message);
                    }}
                  />
                ) : (
                  <MermaidBlock
                    source={renderSource}
                    theme={theme}
                    onRendered={handleRendered}
                    onError={(message) => {
                      setRenderedSvg('');
                      setRenderError(message);
                    }}
                  />
                )}
              </DiagramViewport>
            ) : (
              <div className="empty-workspace">
                <span className="empty-workspace-icon" aria-hidden="true">◇</span>
                <h2>Nothing to preview</h2>
                <p>Enter {languageLabel} source or choose a template.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );

}
