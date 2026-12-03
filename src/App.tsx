import {
  ChangeEvent,
  FormEvent,
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  CSSProperties,
  DragEvent as ReactDragEvent,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { ApiError, createNote, deleteNote, listNotes, unlock, updateNote } from './lib/api';
import type { Note, SaveState, ThemePreference, WorkspaceMode } from './lib/types';
import {
  buildOverwriteNotePatch,
  createLocalMarkdownPreview,
  formatNoteSnippet,
  validateMarkdownFile,
} from './lib/markdownImport';
import type { LocalMarkdownPreview } from './lib/markdownImport';
import {
  createOfflineNote,
  importMarkdownIntoOfflineNotes,
  loadOfflineWorkspaceState,
  saveOfflineWorkspaceState,
} from './lib/offlineStorage';
import type { OfflineAppView, OfflineWorkspaceState } from './lib/offlineStorage';
import { ShareButton } from './components/ShareButton';
import { SaveControls, useAutoSave } from './components/SaveControls';
import { ThemeSelect } from './components/ThemeSelect';
import { AppIcon } from './components/AppIcon';
import { QuickCapture } from './components/QuickCapture';
import type { NoteDraft } from './components/QuickCapture';
import { MarkdownOutline } from './components/MarkdownOutline';
import type { MarkdownOutlineEntry } from './lib/markdownStructure';
import {
  canManualSaveNote,
  resolveNoteSaveState,
  shouldAutoFlushOnTransition,
  shouldScheduleAutoSave,
} from './lib/autoSave';
import { DEFAULT_LIVE_MERMAID_SOURCE, DEFAULT_LIVE_UML_SOURCE } from './lib/diagramDefaults';
import { getDiagramTheme, getThemeColor, isThemePreference, resolveTheme } from './lib/theme';

const MarkdownEditor = lazy(() =>
  import('./components/MarkdownEditor').then((module) => ({ default: module.MarkdownEditor })),
);
const MarkdownPreview = lazy(() =>
  import('./components/MarkdownPreview').then((module) => ({ default: module.MarkdownPreview })),
);
const LiveUmlWorkspace = lazy(() =>
  import('./components/LiveUmlWorkspace').then((module) => ({ default: module.LiveUmlWorkspace })),
);

function WorkspaceLoading({ label }: { label: string }) {
  return <div className="empty-workspace" role="status">{label}</div>;
}

type MobileView = 'notes' | 'editor' | 'preview';
type AppView = OfflineAppView;

const LAYOUT_STORAGE_KEY = 'yonote-layout-v1';
const THEME_STORAGE_KEY = 'yonote-theme';
const DEFAULT_EDITOR_RATIO = 50;
const MIN_EDITOR_RATIO = 25;
const MAX_EDITOR_RATIO = 75;

interface StoredLayout {
  sidebarCollapsed: boolean;
  editorRatio: number;
}

const DEFAULT_LAYOUT: StoredLayout = {
  sidebarCollapsed: false,
  editorRatio: DEFAULT_EDITOR_RATIO,
};
const DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function getInitialLayout(): StoredLayout {
  try {
    const stored = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!stored) {
      return DEFAULT_LAYOUT;
    }

    const parsed = JSON.parse(stored) as Partial<StoredLayout>;
    return {
      sidebarCollapsed: parsed.sidebarCollapsed === true,
      editorRatio:
        typeof parsed.editorRatio === 'number' && Number.isFinite(parsed.editorRatio)
          ? clamp(parsed.editorRatio, MIN_EDITOR_RATIO, MAX_EDITOR_RATIO)
          : DEFAULT_EDITOR_RATIO,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function formatDate(timestamp: number): string {
  return DATE_FORMATTER.format(new Date(timestamp));
}

function getInitialTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(getInitialTheme);
  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const resolvedTheme = resolveTheme(preference, systemDark);
  const diagramTheme = getDiagramTheme(resolvedTheme);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = diagramTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Appearance still works for the current session when storage is unavailable.
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getThemeColor(resolvedTheme));
  }, [diagramTheme, preference, resolvedTheme]);

  return { preference, resolvedTheme, diagramTheme, setPreference };
}

function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(
    () => window.matchMedia('(display-mode: standalone)').matches,
  );

  useEffect(() => {
    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setPromptEvent(null);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }, [promptEvent]);

  return { canInstall: Boolean(promptEvent) && !installed, install };
}

function UnlockScreen({
  onUnlock,
  onOffline,
  theme,
  onThemeChange,
  canInstall,
  onInstall,
}: {
  onUnlock: (key: string) => Promise<void>;
  onOffline: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  canInstall: boolean;
  onInstall: () => Promise<void>;
}) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showKey, setShowKey] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key) return;
    setSubmitting(true);
    setError('');
    try {
      await onUnlock(key);
      setKey('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to unlock YONOTE.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="unlock-page">
      <header className="unlock-header">
        <div className="brand brand-large">
          <span>Y</span>
          <div>
            <strong>YONOTE</strong>
            <small>Notes and diagrams</small>
          </div>
        </div>
        <div className="unlock-tools">
          {canInstall && (
            <button className="ghost-button" type="button" onClick={() => void onInstall()}>
              Install app
            </button>
          )}
          <ThemeSelect value={theme} onChange={onThemeChange} />
        </div>
      </header>

      <section className="unlock-layout">
        <div className="unlock-intro">
          <span className="eyebrow">Private · Fast · Installable</span>
          <h1>Write clearly.<br /><span>Think visually.</span></h1>
          <p>
            A focused Markdown workspace with local Mermaid and PlantUML rendering,
            designed for both cloud notes and private offline sessions.
          </p>
          <div className="feature-pills" aria-label="YONOTE features">
            <span>Markdown</span>
            <span>Mermaid</span>
            <span>PlantUML</span>
            <span>PWA offline</span>
          </div>
        </div>

        <form className="unlock-card" onSubmit={submit}>
          <div className="unlock-card-heading">
            <span className="section-label">Cloud workspace</span>
            <h2>Open your notes</h2>
            <p>Enter your access key. The key and session token stay out of browser storage.</p>
          </div>

          <label className="field-label" htmlFor="access-key">Access key</label>
          <div className="access-key-field">
            <AppIcon name="lock" />
            <input
              id="access-key"
              type={showKey ? 'text' : 'password'}
              value={key}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setKey(event.target.value)}
              autoComplete="current-password"
              autoFocus
              maxLength={512}
              placeholder="Enter access key"
              aria-describedby="access-key-help"
            />
            <button
              type="button"
              className="key-visibility-button"
              aria-label={showKey ? 'Hide access key' : 'Show access key'}
              title={showKey ? 'Hide access key' : 'Show access key'}
              aria-pressed={showKey}
              onClick={() => setShowKey((visible) => !visible)}
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
          <p className="field-help" id="access-key-help">Used only to open this session—never saved in the browser.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-button unlock-submit" type="submit" disabled={!key || submitting}>
            {submitting ? 'Opening workspace…' : 'Open cloud notes'}
          </button>

          <div className="unlock-divider"><span>Private workspace</span></div>
          <button className="offline-workspace-button" type="button" onClick={onOffline}>
            <span className="offline-workspace-icon" aria-hidden="true"><AppIcon name="offline" /></span>
            <span>
              <strong>Open Private Offline Mode</strong>
              <small>Notes and live diagrams saved in browser storage. Nothing is sent to D1.</small>
            </span>
            <span className="offline-workspace-arrow" aria-hidden="true"><AppIcon name="arrow-right" /></span>
          </button>
        </form>
      </section>
    </main>
  );
}

export default function App() {
  const [initialLayout] = useState(getInitialLayout);
  const [initialOffline] = useState(loadOfflineWorkspaceState);
  const [mode, setMode] = useState<WorkspaceMode>(() =>
    initialOffline.isActive ? 'offline' : 'locked',
  );
  const [appView, setAppView] = useState<AppView>(() =>
    initialOffline.isActive ? initialOffline.appView : 'notes',
  );
  const [liveUmlSource, setLiveUmlSource] = useState(() => initialOffline.liveUmlSource);
  const [liveMermaidSource, setLiveMermaidSource] = useState(
    () => initialOffline.liveMermaidSource,
  );
  const [token, setToken] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>(() =>
    initialOffline.isActive ? initialOffline.notes : [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialOffline.isActive ? initialOffline.selectedId : null,
  );
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [saveState, setSaveState] = useState<SaveState>(() =>
    initialOffline.isActive ? 'offline' : 'idle',
  );
  const [mobileView, setMobileView] = useState<MobileView>(() => {
    if (!initialOffline.isActive || !initialOffline.selectedId) return 'notes';
    return initialOffline.isViewOnly ? 'preview' : 'editor';
  });
  const [editSignal, setEditSignal] = useState(0);
  const [localPreview, setLocalPreview] = useState<LocalMarkdownPreview | null>(null);
  const [isLocalPreviewActive, setIsLocalPreviewActive] = useState(false);
  const [outline, setOutline] = useState<{ noteId: string; entries: MarkdownOutlineEntry[] } | null>(null);
  const [isViewOnly, setIsViewOnly] = useState(() =>
    initialOffline.isActive ? initialOffline.isViewOnly : false,
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [savingLocalPreview, setSavingLocalPreview] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialLayout.sidebarCollapsed);
  const [editorRatio, setEditorRatio] = useState(initialLayout.editorRatio);
  const { preference: themePreference, diagramTheme, setPreference: setThemePreference } = useTheme();
  const { canInstall, install } = useInstallPrompt();

  const modeRef = useRef<WorkspaceMode>(mode);
  const workspaceGenerationRef = useRef(0);
  const notesRef = useRef(notes);
  const selectedIdRef = useRef(selectedId);
  const dirtyIdsRef = useRef(new Set<string>());
  const inFlightRef = useRef(new Set<string>());
  const timerRef = useRef<number | null>(null);
  const clearSaveTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);
  const { autoSave, autoSaveRef, toggleAutoSave } = useAutoSave(clearSaveTimer);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const isOfflineMode = mode === 'offline';
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({
          sidebarCollapsed,
          editorRatio: Math.round(editorRatio * 10) / 10,
        } satisfies StoredLayout),
      );
    } catch {
      // Layout still works for the current session when storage is unavailable.
    }
  }, [editorRatio, sidebarCollapsed]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (mode !== 'offline') return;
    const saved = saveOfflineWorkspaceState({
      isActive: true,
      appView,
      notes,
      selectedId,
      isViewOnly,
      liveUmlSource,
      liveMermaidSource,
    });
    if (!saved) {
      setSaveState('error');
      setGlobalError('Unable to save offline workspace to browser storage.');
    }
  }, [appView, isViewOnly, liveMermaidSource, liveUmlSource, mode, notes, selectedId]);

  const resetViewAndPreviewState = useCallback(() => {
    setLocalPreview(null);
    setIsLocalPreviewActive(false);
    setIsViewOnly(false);
    setOutline(null);
  }, []);

  const lock = useCallback(() => {
    workspaceGenerationRef.current += 1;
    if (modeRef.current === 'offline') {
      const currentSaved = loadOfflineWorkspaceState();
      saveOfflineWorkspaceState({
        ...currentSaved,
        isActive: false,
      });
    }
    modeRef.current = 'locked';
    setMode('locked');
    setAppView('notes');
    setLiveUmlSource(DEFAULT_LIVE_UML_SOURCE);
    setLiveMermaidSource(DEFAULT_LIVE_MERMAID_SOURCE);
    setToken(null);
    setNotes([]);
    setSelectedId(null);
    resetViewAndPreviewState();
    setIsDraggingFile(false);
    setSavingLocalPreview(false);
    setSearch('');
    setGlobalError('');
    setSaveState('idle');
    dragDepthRef.current = 0;
    dirtyIdsRef.current.clear();
    inFlightRef.current.clear();
    clearSaveTimer();
  }, [clearSaveTimer, resetViewAndPreviewState]);

  const handleApiFailure = useCallback(
    (cause: unknown, fallback: string) => {
      if (cause instanceof ApiError && cause.status === 401) {
        lock();
        return 'Session expired. Enter the key again.';
      }
      return cause instanceof Error ? cause.message : fallback;
    },
    [lock],
  );

  const flushSave = useCallback(
    async (id: string) => {
      if (mode !== 'online' || !token || inFlightRef.current.has(id) || !dirtyIdsRef.current.has(id)) return;
      const snapshot = notesRef.current.find((note) => note.id === id);
      if (!snapshot) return;

      if (selectedIdRef.current === id) clearSaveTimer();
      dirtyIdsRef.current.delete(id);
      inFlightRef.current.add(id);
      if (selectedIdRef.current === id) setSaveState('saving');

      try {
        const saved = await updateNote(token, snapshot);
        if (modeRef.current !== 'online') return;
        const latest = notesRef.current.find((note) => note.id === id);
        const changedWhileSaving = Boolean(
          latest &&
            (latest.title !== snapshot.title ||
              latest.content !== snapshot.content ||
              latest.isPinned !== snapshot.isPinned),
        );

        setNotes((currentNotes) =>
          currentNotes.map((current) => {
            if (current.id !== id) return current;
            if (!changedWhileSaving) return saved;
            return {
              ...current,
              version: saved.version,
              createdAt: saved.createdAt,
              updatedAt: saved.updatedAt,
            };
          }),
        );

        if (changedWhileSaving) dirtyIdsRef.current.add(id);
        if (selectedIdRef.current === id) setSaveState(changedWhileSaving ? 'unsaved' : 'saved');
      } catch (cause) {
        if (modeRef.current !== 'online') return;
        dirtyIdsRef.current.add(id);
        if (selectedIdRef.current === id) {
          setSaveState(cause instanceof ApiError && cause.status === 409 ? 'conflict' : 'error');
          setGlobalError(handleApiFailure(cause, 'Unable to save the note.'));
        }
      } finally {
        inFlightRef.current.delete(id);
        if (modeRef.current === 'online' && autoSaveRef.current && dirtyIdsRef.current.has(id)) {
          setEditSignal((value) => value + 1);
        }
      }
    },
    [autoSaveRef, clearSaveTimer, handleApiFailure, mode, token],
  );

  useEffect(() => {
    if (!shouldScheduleAutoSave(mode, autoSaveRef.current, selectedId, dirtyIdsRef.current)) return;
    clearSaveTimer();
    timerRef.current = window.setTimeout(() => void flushSave(selectedId), 800);
    return clearSaveTimer;
  }, [autoSaveRef, clearSaveTimer, editSignal, flushSave, mode, selectedId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (mode === 'online' && selectedIdRef.current) void flushSave(selectedIdRef.current);
        if (mode === 'offline') setSaveState('offline');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flushSave, mode]);

  function startPanelResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || window.matchMedia('(max-width: 900px)').matches) return;

    const workspace = workspaceRef.current;
    if (!workspace) return;

    const workspaceRect = workspace.getBoundingClientRect();
    const sidebar = workspace.querySelector<HTMLElement>('.sidebar');
    const sidebarWidth = sidebarCollapsed ? 0 : (sidebar?.getBoundingClientRect().width ?? 0);
    const separatorWidth = event.currentTarget.getBoundingClientRect().width;
    const availableWidth = workspaceRect.width - sidebarWidth - separatorWidth;
    if (availableWidth <= 0) return;

    const contentLeft = workspaceRect.left + sidebarWidth;
    const paneMinimum = 280;
    const dynamicMinimum = Math.max(
      MIN_EDITOR_RATIO,
      (paneMinimum / availableWidth) * 100,
    );
    const dynamicMaximum = Math.min(
      MAX_EDITOR_RATIO,
      100 - (paneMinimum / availableWidth) * 100,
    );

    function updateRatio(clientX: number) {
      const nextRatio = ((clientX - contentLeft) / availableWidth) * 100;
      setEditorRatio(clamp(nextRatio, dynamicMinimum, dynamicMaximum));
    }

    function finishResize() {
      window.removeEventListener('pointermove', moveResize);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
      document.body.classList.remove('yonote-resizing');
    }

    function moveResize(pointerEvent: PointerEvent) {
      updateRatio(pointerEvent.clientX);
    }

    event.preventDefault();
    document.body.classList.add('yonote-resizing');
    updateRatio(event.clientX);
    window.addEventListener('pointermove', moveResize);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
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

  async function performUnlock(key: string) {
    setAppView('notes');
    const nextToken = await unlock(key);
    modeRef.current = 'online';
    setToken(nextToken);
    setMode('online');
    resetViewAndPreviewState();
    setLoading(true);
    setGlobalError('');
    try {
      const loaded = await listNotes(nextToken);
      setNotes(loaded);
      setSelectedId(loaded[0]?.id ?? null);
      setSaveState(loaded.length ? 'saved' : 'idle');
      setMobileView(loaded.length ? 'editor' : 'notes');
    } catch (cause) {
      modeRef.current = 'locked';
      setToken(null);
      setMode('locked');
      throw cause;
    } finally {
      setLoading(false);
    }
  }

  function startOfflineMode() {
    const saved = loadOfflineWorkspaceState();
    const nextState: OfflineWorkspaceState = {
      ...saved,
      isActive: true,
    };
    saveOfflineWorkspaceState(nextState);
    modeRef.current = 'offline';
    notesRef.current = nextState.notes;
    selectedIdRef.current = nextState.selectedId;
    setMode('offline');
    setAppView(nextState.appView);
    setLiveUmlSource(nextState.liveUmlSource);
    setLiveMermaidSource(nextState.liveMermaidSource);
    setToken(null);
    setNotes(nextState.notes);
    setSelectedId(nextState.selectedId);
    setLocalPreview(null);
    setIsLocalPreviewActive(false);
    setIsViewOnly(nextState.isViewOnly);
    setSearch('');
    setGlobalError('');
    setSaveState('offline');
    setMobileView(
      nextState.selectedId ? (nextState.isViewOnly ? 'preview' : 'editor') : 'notes',
    );
    dirtyIdsRef.current.clear();
    inFlightRef.current.clear();
  }

  const selectedNote = notes.find((note) => note.id === selectedId) ?? null;
  const activeLocalPreview = isLocalPreviewActive ? localPreview : null;
  const effectiveViewOnly = Boolean(activeLocalPreview) || isViewOnly;

  const filteredNotes = useMemo(() => {
    const query = deferredSearch.trim().toLocaleLowerCase('vi-VN');
    if (!query) return notes;
    return notes.filter(
      (note) =>
        note.title.toLocaleLowerCase('vi-VN').includes(query) ||
        note.content.toLocaleLowerCase('vi-VN').includes(query),
    );
  }, [deferredSearch, notes]);

  function editSelected(patch: Partial<Pick<Note, 'title' | 'content' | 'isPinned'>>) {
    if (!selectedId || effectiveViewOnly) return;
    const now = Date.now();
    setNotes((current) =>
      current.map((note) => (note.id === selectedId ? { ...note, ...patch, updatedAt: now } : note)),
    );
    setGlobalError('');

    if (isOfflineMode) {
      setSaveState('offline');
      return;
    }

    dirtyIdsRef.current.add(selectedId);
    setSaveState('unsaved');
    if (autoSaveRef.current) {
      setEditSignal((value) => value + 1);
    }
  }

  function applyChecklistEdit(content: string, expectedContent: string) {
    const current = notesRef.current.find((note) => note.id === selectedIdRef.current);
    if (!current || current.id !== selectedId || current.content !== expectedContent || effectiveViewOnly) return;
    editSelected({ content });
  }

  function selectNote(id: string) {
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      void flushSave(selectedId);
    }
    setSelectedId(id);
    setIsLocalPreviewActive(false);
    setSaveState(resolveNoteSaveState(mode, id, dirtyIdsRef.current));
    setGlobalError('');
    setMobileView(isViewOnly ? 'preview' : 'editor');
  }

  async function addNote(draft?: NoteDraft): Promise<boolean> {
    if (isOfflineMode) {
      const note = createOfflineNote(draft?.title || 'Untitled offline note', draft?.content ?? '');
      setNotes((current) => [note, ...current]);
      setSelectedId(note.id);
      setIsLocalPreviewActive(false);
      setIsViewOnly(false);
      setSaveState('offline');
      setMobileView('editor');
      return true;
    }

    if (!token) return false;
    const generation = workspaceGenerationRef.current;
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      void flushSave(selectedId);
    }
    setGlobalError('');
    try {
      const note = await createNote(token, draft ? { title: draft.title || 'Untitled note', content: draft.content } : undefined);
      if (workspaceGenerationRef.current !== generation || modeRef.current !== 'online') return false;
      setNotes((current) => [note, ...current]);
      setSelectedId(note.id);
      setIsLocalPreviewActive(false);
      setIsViewOnly(false);
      setSaveState('saved');
      setMobileView('editor');
      return true;
    } catch (cause) {
      if (workspaceGenerationRef.current === generation && modeRef.current === 'online') {
        setGlobalError(handleApiFailure(cause, 'Unable to create a note.'));
      }
      return false;
    }
  }

  async function removeSelected() {
    if (!selectedNote || effectiveViewOnly) return;
    if (!window.confirm(`Delete “${selectedNote.title}”?`)) return;

    if (isOfflineMode) {
      const remaining = notes.filter((note) => note.id !== selectedNote.id);
      setNotes(remaining);
      setSelectedId(remaining[0]?.id ?? null);
      setSaveState('offline');
      setMobileView(remaining.length ? 'editor' : 'notes');
      return;
    }

    if (!token) return;
    try {
      await deleteNote(token, selectedNote.id);
      dirtyIdsRef.current.delete(selectedNote.id);
      const remaining = notes.filter((note) => note.id !== selectedNote.id);
      const nextSelectedId = remaining[0]?.id ?? null;
      setNotes(remaining);
      setSelectedId(nextSelectedId);
      setSaveState(resolveNoteSaveState('online', nextSelectedId, dirtyIdsRef.current));
      setMobileView(remaining.length ? 'editor' : 'notes');
    } catch (cause) {
      setGlobalError(handleApiFailure(cause, 'Unable to delete the note.'));
    }
  }

  function downloadMarkdown(title: string, content: string) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const filename = title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'note';
    anchor.href = url;
    anchor.download = `${filename}.md`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function downloadSelected() {
    if (!selectedNote) return;
    downloadMarkdown(selectedNote.title, selectedNote.content);
  }

  function downloadLocalPreview() {
    if (!localPreview) return;
    downloadMarkdown(localPreview.title, localPreview.content);
  }

  function importMarkdownFile(file: File) {
    const precheck = validateMarkdownFile(file);
    if (!precheck.valid) {
      setGlobalError(precheck.error);
      return;
    }

    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (modeRef.current === 'locked' || typeof reader.result !== 'string') return;
      const postcheck = validateMarkdownFile(file, reader.result);
      if (!postcheck.valid) {
        setGlobalError(postcheck.error);
        return;
      }

      if (modeRef.current === 'offline') {
        const imported = importMarkdownIntoOfflineNotes(
          notesRef.current,
          file.name,
          reader.result,
        );
        notesRef.current = imported.notes;
        selectedIdRef.current = imported.selectedId;
        setNotes(imported.notes);
        setSelectedId(imported.selectedId);
        setLocalPreview(null);
        setIsLocalPreviewActive(false);
        setIsViewOnly(imported.isViewOnly);
        setSaveState('offline');
        setGlobalError('');
        setMobileView('preview');
        return;
      }

      if (
        shouldAutoFlushOnTransition(
          modeRef.current,
          autoSaveRef.current,
          selectedIdRef.current,
          dirtyIdsRef.current,
        )
      ) {
        void flushSave(selectedIdRef.current);
      }

      const preview = createLocalMarkdownPreview(file.name, reader.result);
      setLocalPreview(preview);
      setIsLocalPreviewActive(true);
      setGlobalError('');
      setMobileView('preview');
    });
    reader.addEventListener('error', () => {
      if (modeRef.current === 'locked') return;
      setGlobalError('Unable to read the selected Markdown file.');
    });
    reader.readAsText(file);
  }

  function handleImportInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    importMarkdownFile(file);
  }

  function hasDraggedFiles(event: ReactDragEvent<HTMLElement>): boolean {
    return Array.from(event.dataTransfer.types).includes('Files');
  }

  function handleWorkspaceDragEnter(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  }

  function handleWorkspaceDragOver(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleWorkspaceDragLeave(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  }

  function handleWorkspaceDrop(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) importMarkdownFile(file);
  }

  function closeLocalPreview() {
    setLocalPreview(null);
    setIsLocalPreviewActive(false);
    setMobileView(selectedNote ? (isViewOnly ? 'preview' : 'editor') : 'notes');
  }

  async function saveLocalPreviewAsNewNote() {
    if (!localPreview || savingLocalPreview) return;

    if (isOfflineMode) {
      const note = createOfflineNote(localPreview.title, localPreview.content);
      setNotes((current) => [note, ...current]);
      setSelectedId(note.id);
      resetViewAndPreviewState();
      setSaveState('offline');
      setGlobalError('');
      setMobileView('editor');
      return;
    }

    if (!token) return;
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      await flushSave(selectedId);
    }

    setSavingLocalPreview(true);
    setGlobalError('');
    setSaveState('saving');
    try {
      const saved = await createNote(token, {
        title: localPreview.title,
        content: localPreview.content,
      });
      if (modeRef.current !== 'online') return;
      setNotes((current) => [saved, ...current]);
      setSelectedId(saved.id);
      resetViewAndPreviewState();
      setSaveState('saved');
      setMobileView('editor');
    } catch (cause) {
      if (modeRef.current !== 'online') return;
      setSaveState('error');
      setGlobalError(handleApiFailure(cause, 'Unable to save imported Markdown as a new note.'));
    } finally {
      if (modeRef.current === 'online') {
        setSavingLocalPreview(false);
      }
    }
  }

  async function overwriteSelectedWithLocalPreview() {
    if (!localPreview || !selectedNote || savingLocalPreview) return;
    const targetTitle = selectedNote.title || 'Untitled note';
    if (!window.confirm(`Overwrite “${targetTitle}” with “${localPreview.fileName}”?`)) return;

    const patch = buildOverwriteNotePatch(selectedNote, localPreview);
    const now = Date.now();
    const updatedNote: Note = {
      ...selectedNote,
      ...patch,
      updatedAt: now,
    };

    setNotes((current) =>
      current.map((note) => (note.id === selectedNote.id ? updatedNote : note)),
    );
    notesRef.current = notesRef.current.map((note) =>
      note.id === selectedNote.id ? updatedNote : note,
    );
    resetViewAndPreviewState();
    setGlobalError('');
    setMobileView('editor');

    if (isOfflineMode) {
      setSaveState('offline');
      return;
    }

    dirtyIdsRef.current.add(selectedNote.id);
    await flushSave(selectedNote.id);
  }

  function enableViewOnlyMode() {
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      void flushSave(selectedId);
    }
    setIsViewOnly(true);
    setMobileView('preview');
  }

  function enableEditMode() {
    setIsViewOnly(false);
    setMobileView('editor');
  }

  if (mode === 'offline' && appView === 'uml') {
    return (
      <Suspense fallback={<WorkspaceLoading label="Loading diagram workspace…" />}>
        <LiveUmlWorkspace
          plantUmlSource={liveUmlSource}
          onPlantUmlSourceChange={setLiveUmlSource}
          mermaidSource={liveMermaidSource}
          onMermaidSourceChange={setLiveMermaidSource}
          theme={diagramTheme}
          themePreference={themePreference}
          onThemeChange={setThemePreference}
          onClose={() => setAppView('notes')}
          onExit={lock}
          canInstall={canInstall}
          onInstall={install}
        />
      </Suspense>
    );
  }

  if (mode === 'locked') {
    return (
      <UnlockScreen
        onUnlock={performUnlock}
        onOffline={startOfflineMode}
        theme={themePreference}
        onThemeChange={setThemePreference}
        canInstall={canInstall}
        onInstall={install}
      />
    );
  }

  return (
    <main className="app-shell">
      <a className="skip-link" href="#workspace-content">Skip to workspace</a>
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        className="visually-hidden"
        aria-label="Import Markdown file"
        onChange={handleImportInputChange}
      />
      <header className="topbar">
        <div className="brand">
          <span>Y</span>
          <div className="brand-copy">
            <strong>YONOTE</strong>
            <small>{isOfflineMode ? 'Private workspace' : 'Cloud workspace'}</small>
          </div>
        </div>

        <div className="topbar-context">
          {isOfflineMode ? (
            <nav className="workspace-switcher" aria-label="Private workspace tools">
              <button type="button" className="active" aria-current="page">Offline Notes</button>
              <button type="button" onClick={() => setAppView('uml')}>Live Diagram</button>
            </nav>
          ) : (
            <span className="cloud-context"><AppIcon name="cloud" /> Cloud notes</span>
          )}
        </div>

        <nav className="mobile-tabs" aria-label="Note workspace views">
          <button type="button" aria-current={mobileView === 'notes' ? 'page' : undefined} className={mobileView === 'notes' ? 'active' : ''} onClick={() => setMobileView('notes')}>Notes</button>
          <button type="button" aria-current={mobileView === 'editor' ? 'page' : undefined} className={mobileView === 'editor' ? 'active' : ''} disabled={!selectedNote || Boolean(activeLocalPreview)} onClick={enableEditMode}>Edit</button>
          <button type="button" aria-current={mobileView === 'preview' ? 'page' : undefined} className={mobileView === 'preview' ? 'active' : ''} disabled={!selectedNote && !activeLocalPreview} onClick={() => setMobileView('preview')}>Preview</button>
        </nav>

        <div className="topbar-actions">
          <SaveControls
            mode={mode}
            saveState={saveState}
            autoSave={autoSave}
            canManualSave={canManualSaveNote(
              mode,
              Boolean(selectedNote),
              isLocalPreviewActive,
              saveState,
            )}
            onToggleAutoSave={toggleAutoSave}
            onManualSave={() => {
              if (selectedId) void flushSave(selectedId);
            }}
          />
          {canInstall && <button className="ghost-button quiet" type="button" onClick={() => void install()}>Install</button>}
          <ThemeSelect compact value={themePreference} onChange={setThemePreference} />
          <button className="ghost-button" type="button" onClick={lock}>{isOfflineMode ? 'Exit' : 'Lock'}</button>
        </div>
      </header>

      {isOfflineMode && (
        <div className="offline-banner">
          <AppIcon name="offline" />
          <span><strong>Private Offline Mode</strong> · Notes and diagrams are saved locally in this browser. Nothing is sent to D1.</span>
        </div>
      )}
      {globalError && <div className="global-error" role="alert">{globalError}</div>}

      <div
        id="workspace-content"
        tabIndex={-1}
        ref={workspaceRef}
        className={`workspace ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${effectiveViewOnly ? 'view-only-mode' : ''} ${isDraggingFile ? 'is-dragging-file' : ''}`}
        onDragEnter={handleWorkspaceDragEnter}
        onDragOver={handleWorkspaceDragOver}
        onDragLeave={handleWorkspaceDragLeave}
        onDrop={handleWorkspaceDrop}
        style={
          {
            '--editor-grow': editorRatio,
            '--preview-grow': 100 - editorRatio,
          } as CSSProperties
        }
      >
        {sidebarCollapsed && (
          <div className="sidebar-restore-rail">
            <button
              className="sidebar-restore-button"
              type="button"
              aria-label="Show notes sidebar"
              title="Show notes sidebar"
              onClick={() => setSidebarCollapsed(false)}
            >
              <AppIcon name="chevron-right" />
            </button>
          </div>
        )}

        <aside className={`sidebar ${mobileView === 'notes' ? 'mobile-active' : ''}`}>
          <div className="sidebar-heading">
            <div className="sidebar-heading-title-row">
              <div className="sidebar-heading-title">
                <span className="section-label">Workspace</span>
                <strong>Notes</strong>
              </div>
              <div className="sidebar-heading-meta">
                <span className="count-badge" aria-label={`${notes.length} notes`}>{notes.length}</span>
                <button
                  className="sidebar-collapse-button"
                  type="button"
                  aria-label="Hide notes sidebar"
                  title="Hide notes sidebar"
                  onClick={() => setSidebarCollapsed(true)}
                >
                  <AppIcon name="chevron-left" />
                </button>
              </div>
            </div>
            <div className="sidebar-heading-actions">
              <button
                className="ghost-button compact button-with-icon sidebar-import-button"
                type="button"
                aria-label="Import Markdown file"
                title={
                  isOfflineMode
                    ? 'Import Markdown file (.md, .markdown, .txt) as a view-only offline note'
                    : 'Import Markdown file (.md, .markdown, .txt) as view-only preview'
                }
                onClick={() => fileInputRef.current?.click()}
              >
                <AppIcon name="upload" />
                <span>Import</span>
              </button>
              <button className="primary-button compact button-with-icon sidebar-new-button" type="button" onClick={() => void addNote()}><AppIcon name="plus" />New note</button>
            </div>
          </div>

          <QuickCapture onSave={addNote} />

          <div className="sidebar-search">
            <AppIcon name="search" />
            <input
              type="search"
              placeholder="Search title or content"
              aria-label="Search notes"
              value={search}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
            />
            {search && (
              <button type="button" aria-label="Clear search" title="Clear search" onClick={() => setSearch('')}><AppIcon name="x" /></button>
            )}
          </div>

          <div className="note-list">
            {localPreview && (
              <div
                className={`note-item local-preview-item ${isLocalPreviewActive ? 'selected' : ''}`}
                role="group"
                aria-label={`Local preview: ${localPreview.title}`}
              >
                <button
                  type="button"
                  className="local-preview-select"
                  aria-current={isLocalPreviewActive ? 'page' : undefined}
                  onClick={() => {
                    setIsLocalPreviewActive(true);
                    setMobileView('preview');
                  }}
                >
                  <div className="note-title-row">
                    <strong>{localPreview.title}</strong>
                    <span className="local-preview-badge">Local · View only</span>
                  </div>
                  <p>{formatNoteSnippet(localPreview.content, 'Empty Markdown file')}</p>
                  <span className="local-preview-meta">{localPreview.fileName} · Not saved to DB</span>
                </button>
                <button
                  type="button"
                  className="local-preview-close"
                  aria-label="Close local preview"
                  title="Close local preview"
                  onClick={closeLocalPreview}
                >
                  <AppIcon name="x" />
                </button>
              </div>
            )}
            {loading && <div className="empty-state" role="status"><span className="loading-spinner" aria-hidden="true" /><strong>Loading notes</strong><p>Preparing your workspace…</p></div>}
            {!loading && filteredNotes.length === 0 && !localPreview && (
              <div className="empty-state">
                <span className="empty-state-icon" aria-hidden="true"><AppIcon name="file" /></span>
                <strong>{notes.length ? 'No results' : 'No notes yet'}</strong>
                <p>{notes.length ? 'Try a different search term.' : 'Create your first note to begin.'}</p>
                {!notes.length && <button className="ghost-button" type="button" onClick={() => void addNote()}>Create note</button>}
              </div>
            )}
            {filteredNotes.map((note) => {
              const isSelected = !isLocalPreviewActive && note.id === selectedId;
              return (
                <button
                  key={note.id}
                  type="button"
                  className={`note-item ${isSelected ? 'selected' : ''}`}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => selectNote(note.id)}
                >
                  <div className="note-title-row">
                    <strong>{note.title || 'Untitled note'}</strong>
                    {note.isPinned && <span className="pin-indicator" title="Pinned" aria-label="Pinned"><AppIcon name="pin" /></span>}
                  </div>
                  <p>{formatNoteSnippet(note.content, 'Empty note')}</p>
                  <time dateTime={new Date(note.updatedAt).toISOString()}>{formatDate(note.updatedAt)}</time>
                </button>
              );
            })}
          </div>
        </aside>

        <section className={`editor-panel ${mobileView === 'editor' && !effectiveViewOnly ? 'mobile-active' : ''}`} aria-label="Markdown editor">
          {selectedNote ? (
            <>
              <div className="document-toolbar">
                <div className="document-title-field">
                  <label className="section-label" htmlFor="note-title-input">Note title</label>
                  <span className="title-input-wrap">
                    <input
                      id="note-title-input"
                      ref={titleInputRef}
                      className="title-input"
                      value={selectedNote.title}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => editSelected({ title: event.target.value })}
                      aria-label="Note title"
                      maxLength={200}
                      readOnly={effectiveViewOnly}
                    />
                    {selectedNote.title && !effectiveViewOnly && (
                      <button
                        className="title-clear-button"
                        type="button"
                        aria-label="Clear note title"
                        title="Clear title"
                        onClick={() => {
                          editSelected({ title: '' });
                          titleInputRef.current?.focus();
                        }}
                      >
                        <AppIcon name="x" />
                      </button>
                    )}
                  </span>
                </div>
                <div className="document-actions" aria-label="Note actions">
                  <button
                    className="icon-button button-with-icon"
                    type="button"
                    aria-pressed={isViewOnly}
                    title="Switch to view-only preview mode"
                    onClick={enableViewOnlyMode}
                  >
                    <AppIcon name="eye" />View only
                  </button>
                  <button className="icon-button button-with-icon" type="button" title={selectedNote.isPinned ? 'Unpin note' : 'Pin note'} onClick={() => editSelected({ isPinned: !selectedNote.isPinned })}>
                    <AppIcon name="pin" />{selectedNote.isPinned ? 'Unpin' : 'Pin'}
                  </button>
                  {!isOfflineMode && token && (
                    <ShareButton
                      key={selectedNote.id}
                      token={token}
                      note={selectedNote}
                      onBeforeOpen={() => flushSave(selectedNote.id)}
                    />
                  )}
                  <button className="icon-button button-with-icon" type="button" title="Export Markdown" onClick={downloadSelected}><AppIcon name="download" />Export</button>
                  <button className="icon-button danger button-with-icon" type="button" title="Delete note" onClick={() => void removeSelected()}><AppIcon name="trash" />Delete</button>
                </div>
              </div>
              <div className="panel-heading editor-heading">
                <strong>Markdown</strong>
                <span><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> to save</span>
              </div>
              <Suspense fallback={<WorkspaceLoading label="Loading editor…" />}>
                <MarkdownEditor
                  key={selectedNote.id}
                  value={selectedNote.content}
                  onChange={(content) => editSelected({ content })}
                  theme={diagramTheme}
                  readOnly={effectiveViewOnly}
                  placeholder={'# Start writing\n\n```mermaid\nflowchart LR\n  A --> B\n```'}
                />
              </Suspense>
            </>
          ) : (
            <div className="empty-workspace">
              <span className="empty-workspace-icon" aria-hidden="true"><AppIcon name="sparkles" /></span>
              <h2>No note selected</h2>
              <p>Create a note or choose one from the sidebar.</p>
              <button className="primary-button" type="button" onClick={() => void addNote()}>Create note</button>
            </div>
          )}
        </section>

        <div
          className="workspace-resizer"
          role="separator"
          tabIndex={0}
          aria-label="Resize editor and preview"
          aria-orientation="vertical"
          aria-valuemin={MIN_EDITOR_RATIO}
          aria-valuemax={MAX_EDITOR_RATIO}
          aria-valuenow={Math.round(editorRatio)}
          aria-valuetext={`Editor ${Math.round(editorRatio)}%, preview ${Math.round(100 - editorRatio)}%`}
          title="Drag to resize. Double-click to reset."
          onPointerDown={startPanelResize}
          onKeyDown={handlePanelResizeKeyDown}
          onDoubleClick={() => setEditorRatio(DEFAULT_EDITOR_RATIO)}
        >
          <span aria-hidden="true" />
        </div>

        <section className={`preview-panel ${mobileView === 'preview' || (effectiveViewOnly && mobileView !== 'notes') ? 'mobile-active' : ''}`} aria-label="Markdown preview">
          {activeLocalPreview ? (
            <div className="document-toolbar view-only-toolbar local-preview-toolbar">
              <div className="document-title-field">
                <span className="section-label">Local Markdown preview · View only (not saved to DB)</span>
                <div className="view-only-title-row">
                  <strong className="view-only-title">{activeLocalPreview.title}</strong>
                  <span className="view-only-pill" title={activeLocalPreview.fileName}>
                    <AppIcon name="file" /> {activeLocalPreview.fileName}
                  </span>
                </div>
              </div>
              <div className="document-actions" aria-label="Local preview actions">
                <button
                  className="primary-button compact button-with-icon"
                  type="button"
                  disabled={savingLocalPreview}
                  title={
                    isOfflineMode
                      ? 'Add this file as an offline note in memory and open editor'
                      : 'Save this file as a new note in D1 and open editor'
                  }
                  onClick={() => void saveLocalPreviewAsNewNote()}
                >
                  <AppIcon name="edit" />
                  {savingLocalPreview
                    ? 'Saving…'
                    : isOfflineMode
                      ? 'Add as offline note & Edit'
                      : 'Save as new note & Edit'}
                </button>
                {selectedNote && (
                  <button
                    className="icon-button button-with-icon"
                    type="button"
                    disabled={savingLocalPreview}
                    title={`Overwrite “${selectedNote.title || 'Untitled note'}” with “${activeLocalPreview.fileName}”`}
                    onClick={() => void overwriteSelectedWithLocalPreview()}
                  >
                    <AppIcon name="upload" />Overwrite selected note
                  </button>
                )}
                <button
                  className="icon-button button-with-icon"
                  type="button"
                  title="Export Markdown"
                  onClick={downloadLocalPreview}
                >
                  <AppIcon name="download" />Export
                </button>
                <button
                  className="icon-button danger button-with-icon"
                  type="button"
                  title="Close local preview without saving"
                  onClick={closeLocalPreview}
                >
                  <AppIcon name="x" />Close
                </button>
              </div>
            </div>
          ) : (
            isViewOnly &&
            selectedNote && (
              <div className="document-toolbar view-only-toolbar">
                <div className="document-title-field">
                  <span className="section-label">Note title · View only</span>
                  <div className="view-only-title-row">
                    <strong className="view-only-title">{selectedNote.title || 'Untitled note'}</strong>
                    <span className="view-only-pill">
                      <AppIcon name="eye" /> View only
                    </span>
                  </div>
                </div>
                <div className="document-actions" aria-label="View-only note actions">
                  <button
                    className="primary-button compact button-with-icon"
                    type="button"
                    title="Switch to edit mode"
                    onClick={enableEditMode}
                  >
                    <AppIcon name="edit" />Edit
                  </button>
                  {!isOfflineMode && token && (
                    <ShareButton
                      key={selectedNote.id}
                      token={token}
                      note={selectedNote}
                      onBeforeOpen={() => flushSave(selectedNote.id)}
                    />
                  )}
                  <button
                    className="icon-button button-with-icon"
                    type="button"
                    title="Export Markdown"
                    onClick={downloadSelected}
                  >
                    <AppIcon name="download" />Export
                  </button>
                </div>
              </div>
            )
          )}
          <div className="panel-heading preview-heading">
            <strong>{effectiveViewOnly ? 'View-only Preview' : 'Preview'}</strong>
            <span>
              {activeLocalPreview
                ? 'Memory only · Not saved to D1'
                : isViewOnly
                  ? 'Editing locked · Switch to Edit to modify'
                  : 'Markdown · Mermaid · PlantUML'}
            </span>
          </div>
          {!activeLocalPreview && outline && outline.noteId === selectedNote?.id && (
            <MarkdownOutline
              entries={outline.entries}
              onNavigate={(entry) => document.getElementById(entry.id)?.scrollIntoView({ block: 'start' })}
            />
          )}
          <div className="preview-scroll">
            {activeLocalPreview ? (
              <Suspense fallback={<WorkspaceLoading label="Loading preview…" />}>
                <MarkdownPreview content={activeLocalPreview.content} theme={diagramTheme} />
              </Suspense>
            ) : selectedNote ? (
              <Suspense fallback={<WorkspaceLoading label="Loading preview…" />}>
                <MarkdownPreview
                  key={selectedNote.id}
                  content={selectedNote.content}
                  theme={diagramTheme}
                  onTaskChange={effectiveViewOnly ? undefined : applyChecklistEdit}
                  onOutlineChange={(entries) => setOutline({ noteId: selectedNote.id, entries })}
                />
              </Suspense>
            ) : (
              <div className="empty-workspace">
                <span className="empty-workspace-icon" aria-hidden="true"><AppIcon name="file" /></span>
                <p>Preview will appear here.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
