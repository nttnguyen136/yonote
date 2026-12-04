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
  ReactNode,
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
} from './lib/offlineStorage';
import type { OfflineAppView, OfflineWorkspaceState } from './lib/offlineStorage';
import { ShareButton } from './components/ShareButton';
import { OfflineStorageRecovery } from './components/OfflineStorageRecovery';
import { BulkMarkdownControls } from './components/BulkMarkdownControls';
import { WorkspaceBackupControls } from './components/WorkspaceBackupControls';
import { OfflineArchiveControls } from './components/OfflineArchiveControls';
import { OfflineAttachmentPicker } from './components/OfflineAttachmentPicker';
import { OfflineStorageUsage } from './components/OfflineStorageUsage';
import { recoverTrashedNote, restoreNoteVersion } from './lib/offlineArchive';
import type { OfflineArchive, OfflineNoteVersion, OfflineSaveOptions, OfflineTrashRecord } from './lib/offlineArchive';
import { attachmentMarkdown } from './lib/offlineAttachments';
import type { OfflineAttachment } from './lib/offlineAttachments';
import { serializeWorkspaceBackup } from './lib/workspaceBackup';
import { SaveControls, useAutoSave } from './components/SaveControls';
import { useOfflineWorkspace } from './components/useOfflineWorkspace';
import { ThemeSelect } from './components/ThemeSelect';
import { AppIcon } from './components/AppIcon';
import { QuickCapture } from './components/QuickCapture';
import type { NoteDraft } from './components/QuickCapture';
import type { MarkdownEditorHandle } from './components/MarkdownEditor';
import { preserveEditorFocus, WorkspaceFocusBar } from './components/WorkspaceFocusBar';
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
type FocusedWorkspacePanel = 'editor' | 'preview' | null;
const NEW_NOTE_CONTENT = '# Start writing\n\n';

function closeMenuOnEscape(event: ReactKeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape' || !event.currentTarget.open) return;
  event.preventDefault();
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary')?.focus();
}
const MOBILE_NOTE_FOCUS_KEY = 'yonote-mobile-note-focus-v1';

function loadMobileNoteFocusPreference(): boolean {
  try {
    return window.localStorage.getItem(MOBILE_NOTE_FOCUS_KEY) === 'true';
  } catch {
    return false;
  }
}

const LAYOUT_STORAGE_KEY = 'yonote-layout-v1';
const OFFLINE_EXIT_SUPPRESS_KEY = 'yonote-offline-exit-suppressed-v1';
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
const DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function titleFromFirstHeading(content: string): string {
  const heading = content.match(/^\s{0,3}#\s+(.+?)\s*#*\s*$/m)?.[1]?.trim();
  return heading ?? '';
}

function titleIsPlaceholder(title: string): boolean {
  return !title.trim() || /^untitled(?: offline)? note$/i.test(title.trim());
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
  offlineRecovery,
}: {
  onUnlock: (key: string) => Promise<void>;
  onOffline: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  canInstall: boolean;
  onInstall: () => Promise<void>;
  offlineRecovery?: ReactNode;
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
      setError(cause instanceof ApiError && [401, 403].includes(cause.status)
        ? 'Access key was not accepted. Check the key shared with this workspace and try again.'
        : cause instanceof Error ? cause.message : 'Unable to unlock YONOTE. Try again.');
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
        </div>

        <form className="unlock-card" onSubmit={submit}>
          <button className="offline-workspace-button" type="button" onClick={onOffline} disabled={submitting}>
            <span className="offline-workspace-icon" aria-hidden="true"><AppIcon name="offline" /></span>
            <span>
              <strong>Open Private Offline Mode</strong>
              <small>Notes and live diagrams are saved in this browser.</small>
            </span>
            <span className="offline-workspace-arrow" aria-hidden="true"><AppIcon name="arrow-right" /></span>
          </button>
          <div className="unlock-divider"><span>Cloud workspace</span></div>
          <div className="unlock-card-heading">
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
          <p className="field-help" id="access-key-help">Ask the workspace owner for an Access key. It opens this session only and is never saved in the browser.</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-button unlock-submit" type="submit" disabled={!key || submitting}>
            {submitting ? 'Opening workspace…' : 'Open cloud notes'}
          </button>

        </form>
        {offlineRecovery}
      </section>
    </main>
  );
}

export default function App() {
  const [initialLayout] = useState(getInitialLayout);
  const {
    initial: initialOffline, activity: offlineActivity, failure: offlineFailure, loadSaved, checkpoint,
    listHistory, listTrash, readArchive, readAttachment, deleteTrashedNote, emptyTrash,
  } = useOfflineWorkspace();
  const [offlineReady, setOfflineReady] = useState(false);
  const [changingOffline, setChangingOffline] = useState(false);
  const offlineTransitionRef = useRef(false);
  const [committingOffline, setCommittingOffline] = useState(false);
  const [mode, setMode] = useState<WorkspaceMode>('locked');
  const [appView, setAppView] = useState<AppView>('notes');
  const [liveUmlSource, setLiveUmlSource] = useState(DEFAULT_LIVE_UML_SOURCE);
  const [liveMermaidSource, setLiveMermaidSource] = useState(DEFAULT_LIVE_MERMAID_SOURCE);
  const [token, setToken] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [deletedOfflineRecord, setDeletedOfflineRecord] = useState<OfflineTrashRecord | null>(null);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [offlineExitFailureOpen, setOfflineExitFailureOpen] = useState(false);
  const [cloudLockDialogOpen, setCloudLockDialogOpen] = useState(false);
  const [cloudLockError, setCloudLockError] = useState('');
  const [cloudLockSaving, setCloudLockSaving] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const exitFailureDialogRef = useRef<HTMLDialogElement>(null);
  const cloudLockDialogRef = useRef<HTMLDialogElement>(null);
  const cloudLockAttemptRef = useRef(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [mobileView, setMobileView] = useState<MobileView>('notes');
  const [focusedPanel, setFocusedPanel] = useState<FocusedWorkspacePanel>(null);
  const [mobileNoteFocus, setMobileNoteFocus] = useState(loadMobileNoteFocusPreference);
  const undoToastTimerRef = useRef<number | null>(null);
  const editorRef = useRef<MarkdownEditorHandle>(null);
  const editorFocusTriggerRef = useRef<HTMLButtonElement>(null);
  const previewFocusTriggerRef = useRef<HTMLButtonElement>(null);
  const [editSignal, setEditSignal] = useState(0);
  const [localPreview, setLocalPreview] = useState<LocalMarkdownPreview | null>(null);
  const [isLocalPreviewActive, setIsLocalPreviewActive] = useState(false);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [savingLocalPreview, setSavingLocalPreview] = useState(false);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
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
  const hasCloudDiagramDraft = mode === 'online'
    && (liveUmlSource !== DEFAULT_LIVE_UML_SOURCE || liveMermaidSource !== DEFAULT_LIVE_MERMAID_SOURCE);
  const deferredSearch = useDeferredValue(search);
  const offlineDraft = useMemo<OfflineWorkspaceState | null>(() => isOfflineMode ? ({
    isActive: true,
    appView,
    notes,
    selectedId,
    isViewOnly,
    liveUmlSource,
    liveMermaidSource,
  }) : null, [appView, isOfflineMode, isViewOnly, liveMermaidSource, liveUmlSource, notes, selectedId]);
  const offlineDraftRef = useRef(offlineDraft);

  useEffect(() => {
    offlineDraftRef.current = offlineDraft;
  }, [offlineDraft]);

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
    try {
      window.localStorage.setItem(MOBILE_NOTE_FOCUS_KEY, String(mobileNoteFocus));
    } catch {
      // This optional per-device presentation setting does not affect note storage.
    }
  }, [mobileNoteFocus]);

  useEffect(() => {
    if (undoToastTimerRef.current !== null) window.clearTimeout(undoToastTimerRef.current);
    undoToastTimerRef.current = null;
    if (deletedOfflineRecord) {
      undoToastTimerRef.current = window.setTimeout(() => setDeletedOfflineRecord(null), 10_000);
    }
    return () => {
      if (undoToastTimerRef.current !== null) window.clearTimeout(undoToastTimerRef.current);
      undoToastTimerRef.current = null;
    };
  }, [deletedOfflineRecord]);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (offlineDraft && !changingOffline && !offlineTransitionRef.current) void checkpoint(offlineDraft);
  }, [changingOffline, checkpoint, offlineDraft]);

  const resetViewAndPreviewState = useCallback(() => {
    setLocalPreview(null);
    setIsLocalPreviewActive(false);
    setIsViewOnly(false);
  }, []);

  const lock = useCallback(() => {
    workspaceGenerationRef.current++;
    modeRef.current = 'locked';
    notesRef.current = [];
    selectedIdRef.current = null;
    setMode('locked');
    setAppView('notes');
    setLiveUmlSource(DEFAULT_LIVE_UML_SOURCE);
    setLiveMermaidSource(DEFAULT_LIVE_MERMAID_SOURCE);
    setToken(null);
    setNotes([]);
    setLoading(false);
    setSelectedId(null);
    resetViewAndPreviewState();
    setIsDraggingFile(false);
    setSavingLocalPreview(false);
    setSearch('');
    setGlobalError('');
    setDeleteConfirmationOpen(false);
    setDeletedOfflineRecord(null);
    setCloudLockDialogOpen(false);
    setCloudLockError('');
    setSaveState('idle');
    dragDepthRef.current = 0;
    dirtyIdsRef.current.clear();
    inFlightRef.current.clear();
    clearSaveTimer();
  }, [clearSaveTimer, resetViewAndPreviewState]);

  const applyOfflineState = useCallback((nextState: OfflineWorkspaceState) => {
    workspaceGenerationRef.current++;
    modeRef.current = 'offline';
    notesRef.current = nextState.notes;
    selectedIdRef.current = nextState.selectedId;
    setMode('offline');
    setAppView(nextState.appView);
    setLiveUmlSource(nextState.liveUmlSource);
    setLiveMermaidSource(nextState.liveMermaidSource);
    setToken(null);
    setNotes(nextState.notes);
    setLoading(false);
    setSelectedId(nextState.selectedId);
    setLocalPreview(null);
    setIsLocalPreviewActive(false);
    setIsViewOnly(nextState.isViewOnly);
    setSearch('');
    setGlobalError('');
    setSaveState('offline');
    setMobileView(nextState.selectedId ? (nextState.isViewOnly ? 'preview' : 'editor') : 'notes');
    dirtyIdsRef.current.clear();
    inFlightRef.current.clear();
  }, []);

  useEffect(() => {
    if (initialOffline === undefined) return;
    let suppressOfflineReopen = false;
    try {
      suppressOfflineReopen = window.sessionStorage.getItem(OFFLINE_EXIT_SUPPRESS_KEY) === 'true';
    } catch {
      // Session storage is optional; the offline workspace remains recoverable in IndexedDB.
    }
    if (initialOffline?.isActive && !suppressOfflineReopen) applyOfflineState(initialOffline);
    setOfflineReady(true);
  }, [applyOfflineState, initialOffline]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteConfirmationOpen && !dialog.open) dialog.showModal();
    else if (!deleteConfirmationOpen && dialog.open) dialog.close();
  }, [deleteConfirmationOpen]);

  useEffect(() => {
    const dialog = exitFailureDialogRef.current;
    if (!dialog) return;
    if (offlineExitFailureOpen && !dialog.open) dialog.showModal();
    else if (!offlineExitFailureOpen && dialog.open) dialog.close();
  }, [offlineExitFailureOpen]);

  useEffect(() => {
    const dialog = cloudLockDialogRef.current;
    if (!dialog) return;
    if (cloudLockDialogOpen && !dialog.open) dialog.showModal();
    else if (!cloudLockDialogOpen && dialog.open) dialog.close();
  }, [cloudLockDialogOpen]);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (modeRef.current !== 'online' || (!dirtyIdsRef.current.size && !inFlightRef.current.size)) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, []);

  async function startOfflineMode() {
    if (offlineTransitionRef.current) return;
    offlineTransitionRef.current = true;
    setChangingOffline(true);
    try {
      try {
        window.sessionStorage.removeItem(OFFLINE_EXIT_SUPPRESS_KEY);
      } catch {
        // Entering Offline Mode remains available when session storage is disabled.
      }
      const saved = await loadSaved();
      if (saved) applyOfflineState(saved);
    } finally {
      offlineTransitionRef.current = false;
      setChangingOffline(false);
    }
  }

  async function exitOfflineMode() {
    if (!offlineDraft || offlineTransitionRef.current) return;
    offlineTransitionRef.current = true;
    setChangingOffline(true);
    try {
      const saved = await checkpoint({ ...offlineDraft, isActive: false });
      if (saved) lock();
      else setOfflineExitFailureOpen(true);
    } finally {
      offlineTransitionRef.current = false;
      setChangingOffline(false);
    }
  }

  async function downloadOfflineDraftBeforeExit() {
    if (!offlineDraft) return;
    let contents: string;
    try {
      contents = serializeWorkspaceBackup(offlineDraft, undefined, await readArchive());
    } catch {
      contents = JSON.stringify(offlineDraft, null, 2);
    }
    const blob = new Blob([contents], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'yonote-offline-draft.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setOfflineExitFailureOpen(false);
    try { window.sessionStorage.setItem(OFFLINE_EXIT_SUPPRESS_KEY, 'true'); } catch { /* Optional same-tab refresh guard. */ }
    lock();
  }

  async function lockCloudWorkspace() {
    if (modeRef.current !== 'online') {
      lock();
      return;
    }
    if (dirtyIdsRef.current.size > 0 || inFlightRef.current.size > 0 || hasCloudDiagramDraft) {
      setCloudLockError('');
      setCloudLockDialogOpen(true);
      return;
    }
    lock();
  }

  async function saveAndLockCloudWorkspace() {
    const attempt = ++cloudLockAttemptRef.current;
    setCloudLockSaving(true);
    setCloudLockError('');
    for (const id of [...dirtyIdsRef.current]) void flushSave(id);
    const waitUntil = Date.now() + 5000;
    while (inFlightRef.current.size > 0 && Date.now() < waitUntil) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      if (attempt !== cloudLockAttemptRef.current) return;
    }
    if (attempt !== cloudLockAttemptRef.current) return;
    if (dirtyIdsRef.current.size > 0 || inFlightRef.current.size > 0) {
      setCloudLockError('A save failed or is still in progress. Stay here and retry, or discard changes after the request finishes.');
      setCloudLockSaving(false);
      return;
    }
    setCloudLockSaving(false);
    setCloudLockDialogOpen(false);
    lock();
  }

  function discardAndLockCloudWorkspace() {
    if (cloudLockSaving) return;
    if (inFlightRef.current.size > 0) {
      setCloudLockError('A note save is already in progress and cannot be recalled. Wait for it to finish before discarding changes.');
      return;
    }
    setCloudLockDialogOpen(false);
    lock();
  }

  function getOfflineDraft(): OfflineWorkspaceState {
    const draft = offlineDraftRef.current;
    if (modeRef.current !== 'offline' || !draft) throw new Error('Open Private Offline Mode first.');
    return draft;
  }

  async function commitOfflineWorkspace(expected: OfflineWorkspaceState, next: OfflineWorkspaceState, options?: OfflineSaveOptions): Promise<void> {
    if (offlineTransitionRef.current || getOfflineDraft() !== expected) {
      throw new Error('The workspace changed. Review this operation again before applying it.');
    }
    offlineTransitionRef.current = true;
    setCommittingOffline(true);
    try {
      if (!(await checkpoint(next, false, options))) throw new Error('The workspace could not be saved. Your current notes are still open.');
      applyOfflineState(next);
    } finally {
      offlineTransitionRef.current = false;
      setCommittingOffline(false);
    }
  }

  async function restoreOfflineBackup(expected: OfflineWorkspaceState, next: OfflineWorkspaceState, archive?: OfflineArchive) {
    await commitOfflineWorkspace(expected, next, archive ? { archive } : undefined);
  }

  async function restoreOfflineVersion(version: OfflineNoteVersion) {
    const current = getOfflineDraft();
    await commitOfflineWorkspace(current, restoreNoteVersion(current, version), { checkpointNoteId: version.note.id });
  }

  async function recoverOfflineNote(record: OfflineTrashRecord) {
    const current = getOfflineDraft();
    await commitOfflineWorkspace(current, recoverTrashedNote(current, record));
  }

  async function attachOfflineFile(noteId: string, attachment: OfflineAttachment) {
    const current = getOfflineDraft();
    const note = current.notes.find((item) => item.id === noteId);
    if (!note || current.selectedId !== noteId || current.isViewOnly) throw new Error('Open the note for editing and select the attachment again.');

    const markdown = attachmentMarkdown(attachment);
    const content = note.content ? `${note.content}\n\n${markdown}\n` : `${markdown}\n`;
    await commitOfflineWorkspace(current, {
      ...current,
      notes: current.notes.map((item) => item.id === noteId ? { ...item, content, updatedAt: Date.now() } : item),
    }, { newAttachment: attachment });
  }

  async function importMarkdownBatch(files: readonly LocalMarkdownPreview[]) {
    const current = getOfflineDraft();
    const imported = files.map((file) => createOfflineNote(file.title, file.content));
    if (imported.length === 0) return;
    await commitOfflineWorkspace(current, {
      ...current,
      appView: 'notes',
      notes: [...imported, ...current.notes],
      selectedId: imported[0].id,
      isViewOnly: true,
    });
  }

  async function readExportAttachments() {
    const expected = getOfflineDraft();
    const archive = await readArchive();
    if (getOfflineDraft() !== expected) throw new Error('The workspace changed. Retry the ZIP export.');
    return archive.attachments ?? [];
  }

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
      if (mode !== 'online' || modeRef.current !== 'online' || !token || inFlightRef.current.has(id) || !dirtyIdsRef.current.has(id)) return;
      const generation = workspaceGenerationRef.current;
      const snapshot = notesRef.current.find((note) => note.id === id);
      if (!snapshot) return;

      if (selectedIdRef.current === id) clearSaveTimer();
      dirtyIdsRef.current.delete(id);
      inFlightRef.current.add(id);
      if (selectedIdRef.current === id) setSaveState('saving');

      try {
        const inferredTitle = titleIsPlaceholder(snapshot.title) ? titleFromFirstHeading(snapshot.content) : snapshot.title;
        const saved = await updateNote(token, inferredTitle ? { ...snapshot, title: inferredTitle } : snapshot);
        if (generation !== workspaceGenerationRef.current) return;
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
        if (generation !== workspaceGenerationRef.current) return;
        dirtyIdsRef.current.add(id);
        if (selectedIdRef.current === id) {
          setSaveState(cause instanceof ApiError && cause.status === 409 ? 'conflict' : 'error');
          setGlobalError(handleApiFailure(cause, 'Unable to save the note.'));
        }
      } finally {
        if (generation === workspaceGenerationRef.current) {
          inFlightRef.current.delete(id);
          if (modeRef.current === 'online' && autoSaveRef.current && dirtyIdsRef.current.has(id)) {
            setEditSignal((value) => value + 1);
          }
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
      if (event.key === 'Escape' && !event.isComposing && focusedPanel && !event.defaultPrevented) {
        const overlayOpen = Array.from(document.querySelectorAll('dialog[open], details[name="workspace-actions"][open]'))
          .some((element) => element.getClientRects().length > 0);
        if (overlayOpen) return;
        setFocusedPanel(null);
        window.requestAnimationFrame(() => {
          (focusedPanel === 'preview' && previewFocusTriggerRef.current?.getClientRects().length
            ? previewFocusTriggerRef.current : editorFocusTriggerRef.current)?.focus();
        });
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (mode === 'online' && selectedIdRef.current) void flushSave(selectedIdRef.current);
        if (offlineDraft && !offlineTransitionRef.current) void checkpoint(offlineDraft, true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkpoint, flushSave, focusedPanel, mode, offlineDraft]);

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (focusedPanel !== 'editor' || !workspace) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    let previousOcclusion = 0;
    const updateInset = () => {
      const top = viewport.scale === 1 ? Math.max(0, viewport.offsetTop) : 0;
      const bottom = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - top) : 0;
      if (top + bottom > previousOcclusion) editorRef.current?.keepCaretVisibleOnResize();
      previousOcclusion = top + bottom;
      workspace.style.setProperty('--keyboard-inset', `${bottom}px`);
      workspace.style.setProperty('--focus-viewport-top', `${top}px`);
    };
    updateInset();
    viewport.addEventListener('resize', updateInset);
    viewport.addEventListener('scroll', updateInset);
    return () => {
      viewport.removeEventListener('resize', updateInset);
      viewport.removeEventListener('scroll', updateInset);
      workspace.style.removeProperty('--keyboard-inset');
      workspace.style.removeProperty('--focus-viewport-top');
    };
  }, [focusedPanel]);

  useEffect(() => {
    function closeWorkspaceTools(event: PointerEvent) {
      const menu = document.querySelector<HTMLDetailsElement>('.sidebar-tools[open]');
      if (menu && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener('pointerdown', closeWorkspaceTools);
    return () => document.removeEventListener('pointerdown', closeWorkspaceTools);
  }, []);

  function exitFocusMode(returnToTrigger: boolean) {
    const previousPanel = focusedPanel;
    if (!returnToTrigger) editorRef.current?.keepCaretVisibleOnResize();
    setFocusedPanel(null);
    if (!returnToTrigger) return;
    window.requestAnimationFrame(() => {
      (previousPanel === 'preview' && previewFocusTriggerRef.current?.getClientRects().length
        ? previewFocusTriggerRef.current : editorFocusTriggerRef.current)?.focus();
    });
  }

  function enterFocusMode(panel: Exclude<FocusedWorkspacePanel, null>) {
    document.querySelectorAll('details[name="workspace-actions"][open]').forEach((details) => details.removeAttribute('open'));
    if (panel === 'editor') editorRef.current?.keepCaretVisibleOnResize();
    setFocusedPanel(panel);
  }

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
    if (offlineTransitionRef.current) return;
    const generation = ++workspaceGenerationRef.current;
    setAppView('notes');
    const nextToken = await unlock(key);
    if (generation !== workspaceGenerationRef.current || offlineTransitionRef.current || modeRef.current !== 'locked') return;
    modeRef.current = 'online';
    setToken(nextToken);
    setMode('online');
    resetViewAndPreviewState();
    setLoading(true);
    setGlobalError('');
    try {
      const loaded = await listNotes(nextToken);
      if (generation !== workspaceGenerationRef.current) return;
      setNotes(loaded);
      setSelectedId(loaded[0]?.id ?? null);
      setSaveState(loaded.length ? 'saved' : 'idle');
      setMobileView(loaded.length ? 'editor' : 'notes');
    } catch (cause) {
      if (generation !== workspaceGenerationRef.current) return;
      modeRef.current = 'locked';
      setToken(null);
      setMode('locked');
      throw cause;
    } finally {
      if (generation === workspaceGenerationRef.current) setLoading(false);
    }
  }

  const selectedNote = notes.find((note) => note.id === selectedId) ?? null;
  const activeLocalPreview = isLocalPreviewActive ? localPreview : null;
  const effectiveViewOnly = Boolean(activeLocalPreview) || isViewOnly;
  const isSelectedTitleEditing = Boolean(selectedNote && editingTitleId === selectedNote.id);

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
    if (!selectedId || effectiveViewOnly || offlineTransitionRef.current) return;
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
    if (mobileNoteFocus && window.matchMedia('(max-width: 768px)').matches) enterFocusMode(isViewOnly ? 'preview' : 'editor');
  }

  async function addNote(draft?: NoteDraft): Promise<boolean> {
    if (isOfflineMode) {
      const note = createOfflineNote(draft?.title || 'Untitled offline note', draft ? draft.content : NEW_NOTE_CONTENT);
      setNotes((current) => [note, ...current]);
      setSelectedId(note.id);
      setIsLocalPreviewActive(false);
      setIsViewOnly(false);
      setSaveState('offline');
      setMobileView('editor');
      if (mobileNoteFocus && window.matchMedia('(max-width: 768px)').matches) enterFocusMode('editor');
      return true;
    }

    if (!token) return false;
    const generation = workspaceGenerationRef.current;
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      void flushSave(selectedId);
    }
    setGlobalError('');
    try {
      const note = await createNote(token, draft
        ? { title: draft.title || 'Untitled note', content: draft.content }
        : { title: 'Untitled note', content: NEW_NOTE_CONTENT });
      if (workspaceGenerationRef.current !== generation || modeRef.current !== 'online') return false;
      setNotes((current) => [note, ...current]);
      setSelectedId(note.id);
      setIsLocalPreviewActive(false);
      setIsViewOnly(false);
      setSaveState('saved');
      setMobileView('editor');
      if (mobileNoteFocus && window.matchMedia('(max-width: 768px)').matches) enterFocusMode('editor');
      return true;
    } catch (cause) {
      if (workspaceGenerationRef.current === generation && modeRef.current === 'online') {
        setGlobalError(handleApiFailure(cause, 'Unable to create a note.'));
      }
      return false;
    }
  }

  async function removeSelected() {
    if (!selectedNote || effectiveViewOnly || offlineTransitionRef.current) return;

    if (isOfflineMode) {
      const current = getOfflineDraft();
      const remaining = current.notes.filter((note) => note.id !== selectedNote.id);
      try {
        await commitOfflineWorkspace(current, { ...current, notes: remaining, selectedId: remaining[0]?.id ?? null });
        setDeletedOfflineRecord((await listTrash()).find((record) => record.note.id === selectedNote.id) ?? null);
      } catch (cause) {
        setGlobalError(cause instanceof Error ? cause.message : 'Unable to move the note to Trash.');
      }
      return;
    }

    if (!token) return;
    const generation = workspaceGenerationRef.current;
    try {
      await deleteNote(token, selectedNote.id);
      if (generation !== workspaceGenerationRef.current) return;
      dirtyIdsRef.current.delete(selectedNote.id);
      const remaining = notesRef.current.filter((note) => note.id !== selectedNote.id);
      setNotes(remaining);
      if (selectedIdRef.current !== selectedNote.id) return;
      const nextSelectedId = remaining[0]?.id ?? null;
      setSelectedId(nextSelectedId);
      setSaveState(resolveNoteSaveState('online', nextSelectedId, dirtyIdsRef.current));
      setMobileView(remaining.length ? 'editor' : 'notes');
    } catch (cause) {
      if (generation === workspaceGenerationRef.current) {
        setGlobalError(handleApiFailure(cause, 'Unable to delete the note.'));
      }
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

    const generation = workspaceGenerationRef.current;
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (generation !== workspaceGenerationRef.current || offlineTransitionRef.current || typeof reader.result !== 'string') return;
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
      if (generation !== workspaceGenerationRef.current || offlineTransitionRef.current) return;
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
    const generation = workspaceGenerationRef.current;
    if (shouldAutoFlushOnTransition(mode, autoSave, selectedId, dirtyIdsRef.current)) {
      await flushSave(selectedId);
    }

    if (generation !== workspaceGenerationRef.current) return;

    setSavingLocalPreview(true);
    setGlobalError('');
    setSaveState('saving');
    try {
      const saved = await createNote(token, {
        title: localPreview.title,
        content: localPreview.content,
      });
      if (generation !== workspaceGenerationRef.current) return;
      setNotes((current) => [saved, ...current]);
      setSelectedId(saved.id);
      resetViewAndPreviewState();
      setSaveState('saved');
      setMobileView('editor');
    } catch (cause) {
      if (generation !== workspaceGenerationRef.current) return;
      setSaveState('error');
      setGlobalError(handleApiFailure(cause, 'Unable to save imported Markdown as a new note.'));
    } finally {
      if (generation === workspaceGenerationRef.current) {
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

  if (!offlineReady || changingOffline) {
    return <WorkspaceLoading label={offlineActivity === 'saving' ? 'Saving offline workspace…' : 'Loading offline workspace…'} />;
  }

  const offlineRecovery = (
    <>
      {offlineFailure && (
        <OfflineStorageRecovery
          failure={offlineFailure}
          draft={offlineDraft ?? undefined}
          onRetry={() => {
            if (offlineDraft && offlineFailure.operation === 'save') void checkpoint(offlineDraft, true);
            else void startOfflineMode();
          }}
          onReload={offlineDraft ? () => {
            if (window.confirm('Reload the saved workspace? Export your current draft first to keep unsaved changes.')) {
              void startOfflineMode();
            }
          } : undefined}
        />
      )}
      <dialog
        ref={exitFailureDialogRef}
        className="delete-confirmation-dialog"
        onClose={() => setOfflineExitFailureOpen(false)}
        onClick={(event) => { if (event.target === exitFailureDialogRef.current) exitFailureDialogRef.current.close(); }}
      >
        {offlineDraft && (
          <section className="delete-confirmation" aria-labelledby="offline-exit-title">
            <h2 id="offline-exit-title">Could not save before Exit</h2>
            <p>Your unsaved changes remain in this open workspace. Export a draft before leaving, or exit with only the last saved copy. A refresh may reopen that saved workspace.</p>
            <div className="delete-confirmation-actions">
              <button type="button" className="ghost-button" onClick={() => setOfflineExitFailureOpen(false)}>Stay here</button>
              <button type="button" className="delete-confirm-button" onClick={() => {
                setOfflineExitFailureOpen(false);
                try { window.sessionStorage.setItem(OFFLINE_EXIT_SUPPRESS_KEY, 'true'); } catch { /* Optional same-tab refresh guard. */ }
                lock();
              }}>Exit without saving</button>
              <button type="button" className="primary-button" onClick={() => void downloadOfflineDraftBeforeExit()}>Export draft and Exit</button>
            </div>
          </section>
        )}
      </dialog>
    </>
  );

  const cloudLockDialog = (
    <dialog
      ref={cloudLockDialogRef}
      className="delete-confirmation-dialog"
      onClose={() => {
        cloudLockAttemptRef.current++;
        setCloudLockSaving(false);
        setCloudLockDialogOpen(false);
      }}
      onClick={(event) => { if (event.target === cloudLockDialogRef.current) cloudLockDialogRef.current.close(); }}
    >
      <section className="delete-confirmation" aria-labelledby="cloud-lock-title">
        <h2 id="cloud-lock-title">Lock Cloud Mode?</h2>
        {hasCloudDiagramDraft && <p>Cloud Live Diagram source is kept only in this tab and will be cleared when you lock. It is never saved with your Cloud notes.</p>}
        <p>Choose whether to save pending Cloud note changes before returning to the key screen.</p>
        {cloudLockError && <p role="alert">{cloudLockError}</p>}
        <div className="delete-confirmation-actions">
          <button type="button" className="ghost-button" disabled={cloudLockSaving} onClick={() => setCloudLockDialogOpen(false)}>Stay</button>
          <button type="button" className="delete-confirm-button" disabled={cloudLockSaving || inFlightRef.current.size > 0} onClick={discardAndLockCloudWorkspace}>Discard and Lock</button>
          <button type="button" className="primary-button" disabled={cloudLockSaving} onClick={() => void saveAndLockCloudWorkspace()}>{cloudLockSaving ? 'Saving…' : 'Save and Lock'}</button>
        </div>
      </section>
    </dialog>
  );

  if ((mode === 'offline' || mode === 'online') && appView === 'uml') {
    const generation = workspaceGenerationRef.current;
    return (
      <Suspense fallback={<WorkspaceLoading label="Loading diagram workspace…" />}>
        <LiveUmlWorkspace
          workspaceMode={isOfflineMode ? 'offline' : 'online'}
          plantUmlSource={liveUmlSource}
          onPlantUmlSourceChange={(source) => {
            if (generation === workspaceGenerationRef.current && !offlineTransitionRef.current) setLiveUmlSource(source);
          }}
          mermaidSource={liveMermaidSource}
          onMermaidSourceChange={(source) => {
            if (generation === workspaceGenerationRef.current && !offlineTransitionRef.current) setLiveMermaidSource(source);
          }}
          theme={diagramTheme}
          themePreference={themePreference}
          onThemeChange={setThemePreference}
          onClose={() => setAppView('notes')}
          onExit={isOfflineMode ? exitOfflineMode : lockCloudWorkspace}
          storageNotice={isOfflineMode ? offlineRecovery : undefined}
          workspaceNotice={isOfflineMode ? undefined : cloudLockDialog}
          savingLocally={isOfflineMode && offlineActivity === 'saving'}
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
        offlineRecovery={offlineRecovery}
      />
    );
  }

  return (
    <main className="app-shell" inert={committingOffline} aria-busy={committingOffline}>
      <a className="skip-link" href="#workspace-content">Skip to workspace</a>
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        className="visually-hidden"
        aria-label="Import Markdown file"
        onChange={handleImportInputChange}
      />
      <header className="topbar" inert={Boolean(focusedPanel)}>
        <div className="brand">
          <span>Y</span>
          <div className="brand-copy">
            <strong>YONOTE</strong>
            <small>{isOfflineMode ? 'Private workspace' : 'Cloud workspace'}</small>
          </div>
        </div>

        <div className="topbar-context">
          {isOfflineMode || mode === 'online' ? (
            <nav className="workspace-switcher" aria-label="Private workspace tools">
              <button type="button" className={appView === 'notes' ? 'active' : ''} aria-current={appView === 'notes' ? 'page' : undefined} onClick={() => setAppView('notes')}>{isOfflineMode ? 'Offline Notes' : 'Cloud Notes'}</button>
              <button type="button" className={appView === 'uml' ? 'active' : ''} aria-current={appView === 'uml' ? 'page' : undefined} onClick={() => setAppView('uml')}>Live Diagram</button>
            </nav>
          ) : (
            <span className="cloud-context" title="Live Diagram is available in Private Offline Mode"><AppIcon name="cloud" /> Cloud notes · Diagram offline</span>
          )}
        </div>

        <nav className="mobile-tabs" aria-label="Note workspace views">
          <button type="button" aria-current={mobileView === 'notes' ? 'page' : undefined} className={mobileView === 'notes' ? 'active' : ''} onClick={() => setMobileView('notes')}>Notes</button>
          <button type="button" aria-current={mobileView === 'editor' ? 'page' : undefined} className={mobileView === 'editor' ? 'active' : ''} disabled={!selectedNote || Boolean(activeLocalPreview)} onClick={enableEditMode}>Edit</button>
          <button type="button" aria-current={mobileView === 'preview' ? 'page' : undefined} className={mobileView === 'preview' ? 'active' : ''} disabled={!selectedNote && !activeLocalPreview} onClick={() => setMobileView('preview')}>Preview</button>
        </nav>

        <div className="topbar-actions">
          <div className={`topbar-status-column ${isOfflineMode ? 'is-stacked' : ''}`}>
            <SaveControls
              mode={mode}
              saveState={isOfflineMode
                ? (offlineFailure?.conflict ? 'conflict' : offlineFailure ? 'error' : offlineActivity === 'saving' ? 'saving' : 'offline')
                : saveState}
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
            {isOfflineMode && (
              <span
                className="offline-mode-indicator"
                aria-label="Private Offline Mode. Notes and diagrams are saved locally in this browser. Nothing is sent to D1."
                title="Private Offline Mode · Notes and diagrams are saved locally in this browser. Nothing is sent to D1."
              >
                <AppIcon name="offline" /><span>Offline</span>
              </span>
            )}
          </div>
          {canInstall && <button className="ghost-button quiet topbar-desktop-action" type="button" onClick={() => void install()}>Install</button>}
          <div className="topbar-desktop-action"><ThemeSelect compact value={themePreference} onChange={setThemePreference} /></div>
          <button className="ghost-button topbar-desktop-action" type="button" onClick={() => isOfflineMode ? void exitOfflineMode() : void lockCloudWorkspace()}>{isOfflineMode ? 'Exit' : 'Lock'}</button>
          <details className="topbar-app-menu" name="workspace-actions" onKeyDown={closeMenuOnEscape}>
            <summary aria-label="App menu" title="App menu">⋯</summary>
            <div className="topbar-app-menu-content">
              {mode === 'online' && (
                <button type="button" aria-pressed={autoSave} onClick={toggleAutoSave}>Auto-save: {autoSave ? 'On' : 'Off'}</button>
              )}
              <button type="button" aria-pressed={mobileNoteFocus} onClick={() => setMobileNoteFocus((current) => !current)}>
                Open notes in Focus on mobile: {mobileNoteFocus ? 'On' : 'Off'}
              </button>
              {canInstall && <button type="button" onClick={() => void install()}>Install YONOTE</button>}
              <ThemeSelect compact value={themePreference} onChange={setThemePreference} />
              <button type="button" onClick={() => isOfflineMode ? void exitOfflineMode() : void lockCloudWorkspace()}>{isOfflineMode ? 'Exit Private Mode' : 'Lock Cloud Mode'}</button>
            </div>
          </details>
        </div>
      </header>

      <div inert={Boolean(focusedPanel)}>{isOfflineMode && offlineRecovery}</div>
      {!isOfflineMode && cloudLockDialog}
      {globalError && <div className="global-error" role="alert" inert={Boolean(focusedPanel)}>{globalError}</div>}
          <dialog
        ref={deleteDialogRef}
        className="delete-confirmation-dialog"
        onClose={() => setDeleteConfirmationOpen(false)}
        onClick={(event) => { if (event.target === deleteDialogRef.current) deleteDialogRef.current.close(); }}
      >
        {selectedNote && (
          <section className="delete-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="delete-confirmation-title">
            <h2 id="delete-confirmation-title">{isOfflineMode ? 'Move note to Trash?' : 'Delete note?'}</h2>
            <p><strong>{selectedNote.title || 'Untitled'}</strong> will be removed from your notes{isOfflineMode ? ' and can be recovered from Trash.' : ' permanently.'}</p>
            <div className="delete-confirmation-actions">
              <button type="button" className="ghost-button" onClick={() => setDeleteConfirmationOpen(false)}>Cancel</button>
              <button type="button" className="delete-confirm-button" onClick={() => {
                setDeleteConfirmationOpen(false);
                void removeSelected();
              }}>{isOfflineMode ? 'Move to Trash' : 'Delete note'}</button>
            </div>
          </section>
        )}
      </dialog>
      {isOfflineMode && deletedOfflineRecord && (
        <div className="offline-delete-toast" role="status">
          <span>Moved “{deletedOfflineRecord.note.title || 'Untitled'}” to Trash.</span>
          <button type="button" className="ghost-button compact" onClick={() => {
            void recoverOfflineNote(deletedOfflineRecord).then(() => setDeletedOfflineRecord(null)).catch((cause: unknown) => {
              setGlobalError(cause instanceof Error ? cause.message : 'Unable to undo the deletion.');
            });
          }}>Undo</button>
          <button type="button" className="ghost-button compact" aria-label="Dismiss deletion message" onClick={() => setDeletedOfflineRecord(null)}>×</button>
        </div>
      )}

      <div
        id="workspace-content"
        tabIndex={-1}
        ref={workspaceRef}
        className={`workspace ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${effectiveViewOnly ? 'view-only-mode' : ''} ${isDraggingFile ? 'is-dragging-file' : ''} ${focusedPanel ? `is-focused focus-${focusedPanel}` : ''}`}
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
        {focusedPanel && (
          <WorkspaceFocusBar
            panel={focusedPanel}
            onBack={exitFocusMode}
            onEdit={focusedPanel === 'preview' && selectedNote && !activeLocalPreview ? () => {
              setFocusedPanel(null);
              enableEditMode();
            } : undefined}
          />
        )}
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
              <button className="primary-button compact button-with-icon sidebar-new-button" type="button" onClick={() => void addNote()}><AppIcon name="plus" />New note</button>
              <details className="sidebar-tools" name="workspace-actions" onKeyDown={closeMenuOnEscape}>
                <summary aria-label="Workspace tools" title="Workspace tools"><AppIcon name="more" /></summary>
                <div className="sidebar-tools-content">
                  <div className="sidebar-tools-section">
                    <button
                      className="ghost-button compact button-with-icon sidebar-import-button"
                      type="button"
                      aria-label="Import Markdown file"
                      title={isOfflineMode ? 'Import one Markdown file as a view-only Offline Note' : 'Import one Markdown file as a view-only preview'}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <AppIcon name="upload" /><span>{isOfflineMode ? 'Import one file' : 'Import as preview'}</span>
                    </button>
                    <QuickCapture onSave={addNote} />
                  </div>
                  {offlineDraft && (
                    <>
                      <div className="sidebar-tools-section">
                        <WorkspaceBackupControls getCurrentState={getOfflineDraft} onRestore={restoreOfflineBackup} readArchive={readArchive} />
                      </div>
                      <div className="sidebar-tools-section">
                        <OfflineArchiveControls
                          selectedNote={selectedNote}
                          listHistory={listHistory}
                          listTrash={listTrash}
                          onRestoreVersion={restoreOfflineVersion}
                          onRecoverNote={recoverOfflineNote}
                          onDeleteTrashedNote={deleteTrashedNote}
                          onEmptyTrash={emptyTrash}
                        />
                      </div>
                      <div className="sidebar-tools-section"><OfflineStorageUsage /></div>
                      <div className="sidebar-tools-section">
                        <BulkMarkdownControls
                          notes={offlineDraft.notes}
                          diagrams={{ liveUmlSource: offlineDraft.liveUmlSource, liveMermaidSource: offlineDraft.liveMermaidSource }}
                          onImport={importMarkdownBatch}
                          readAttachments={readExportAttachments}
                        />
                      </div>
                    </>
                  )}
                  {!isOfflineMode && <div className="sidebar-tools-section"><BulkMarkdownControls notes={notes} /></div>}
                </div>
              </details>
            </div>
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
                    <strong>{mode === 'online' && titleIsPlaceholder(note.title)
                      ? titleFromFirstHeading(note.content) || note.title || 'Untitled note'
                      : note.title || 'Untitled note'}</strong>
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
                  <span className="title-input-wrap">
                    <input
                      id="note-title-input"
                      ref={titleInputRef}
                      className="title-input"
                      value={selectedNote.title}
                      placeholder={mode === 'online' && titleIsPlaceholder(selectedNote.title)
                        ? titleFromFirstHeading(selectedNote.content) || 'Note title'
                        : 'Note title'}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => editSelected({ title: event.target.value })}
                      aria-label="Note title"
                      maxLength={200}
                      readOnly={effectiveViewOnly || !isSelectedTitleEditing}
                      onBlur={(event) => {
                        const titleField = event.currentTarget.closest('.document-title-field');
                        if (!titleField?.contains(event.relatedTarget)) setEditingTitleId(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === 'Escape') {
                          event.preventDefault();
                          setEditingTitleId(null);
                          titleInputRef.current?.blur();
                        }
                      }}
                    />
                    {isSelectedTitleEditing && selectedNote.title && !effectiveViewOnly && (
                      <button
                        className="title-clear-button"
                        type="button"
                        aria-label="Clear note title"
                        title="Clear title"
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => {
                          editSelected({ title: '' });
                          titleInputRef.current?.focus();
                        }}
                      >
                        <AppIcon name="x" />
                      </button>
                    )}
                  </span>
                  {!effectiveViewOnly && (
                    <button
                      className={`title-edit-button ${isSelectedTitleEditing ? 'is-editing' : ''}`}
                      type="button"
                      aria-label={isSelectedTitleEditing ? 'Finish editing title' : 'Edit note title'}
                      title={isSelectedTitleEditing ? 'Finish editing title' : 'Edit note title'}
                      onClick={() => {
                        if (isSelectedTitleEditing) {
                          setEditingTitleId(null);
                          titleInputRef.current?.blur();
                          return;
                        }
                        setEditingTitleId(selectedNote.id);
                        window.requestAnimationFrame(() => {
                          titleInputRef.current?.focus();
                          titleInputRef.current?.select();
                        });
                      }}
                    >
                      <AppIcon name="edit" />
                    </button>
                  )}
                </div>
                <div className="document-actions" aria-label="Note actions">
                  <button
                    ref={editorFocusTriggerRef}
                    className="focus-toggle"
                    type="button"
                    aria-label="Focus editor"
                    title="Focus editor"
                    onPointerDown={preserveEditorFocus}
                    onClick={() => enterFocusMode('editor')}
                  >
                    <AppIcon name="expand" /><span>Focus</span>
                  </button>
                  <details className="note-actions-more" name="workspace-actions" onKeyDown={closeMenuOnEscape}>
                    <summary aria-label="Note actions" title="Note actions"><AppIcon name="more" /><span>More</span></summary>
                    <div className="note-actions-menu">
                      <button type="button" onClick={enableViewOnlyMode}><AppIcon name="eye" />View only</button>
                      <button className="desktop-focus-preview-action" type="button" onClick={() => enterFocusMode('preview')}>Focus preview</button>
                      <button type="button" onClick={() => editSelected({ isPinned: !selectedNote.isPinned })}><AppIcon name="pin" />{selectedNote.isPinned ? 'Unpin note' : 'Pin note'}</button>
                      {isOfflineMode && !effectiveViewOnly && <OfflineAttachmentPicker key={selectedNote.id} onAttach={(file) => attachOfflineFile(selectedNote.id, file)} />}
                      {!isOfflineMode && token && <ShareButton key={selectedNote.id} token={token} note={selectedNote} onBeforeOpen={() => flushSave(selectedNote.id)} />}
                      <button type="button" onClick={downloadSelected}><AppIcon name="download" />Download Markdown</button>
                      <hr />
                      <button className="danger" type="button" onClick={() => setDeleteConfirmationOpen(true)}><AppIcon name="trash" />Delete note</button>
                    </div>
                  </details>
                </div>
              </div>
              <Suspense fallback={<WorkspaceLoading label="Loading editor…" />}>
                <MarkdownEditor
                  ref={editorRef}
                  key={selectedNote.id}
                  value={selectedNote.content}
                  onChange={(content) => editSelected({ content })}
                  theme={diagramTheme}
                  readOnly={effectiveViewOnly}
                  placeholder="Write Markdown here…"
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
                  : 'Markdown · Diagrams · Charts'}
            </span>
            <button ref={previewFocusTriggerRef} className="focus-toggle" type="button" onClick={() => enterFocusMode('preview')}>Focus</button>
          </div>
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
                  resolveAttachment={isOfflineMode ? readAttachment : undefined}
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
      <nav className="mobile-bottom-bar" aria-label="Workspace shortcuts" inert={Boolean(focusedPanel)}>
        <button type="button" onClick={() => setMobileView('notes')}><AppIcon name="file" /><span>Notes</span></button>
        {(mode === 'online' || isOfflineMode) && <button type="button" onClick={() => setAppView('uml')}><AppIcon name="offline" /><span>Diagram</span></button>}
        <button type="button" onClick={() => void addNote()}><AppIcon name="plus" /><span>New note</span></button>
        <button type="button" onClick={() => {
          setMobileView('notes');
          window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.sidebar-search input')?.focus());
        }}><AppIcon name="search" /><span>Search</span></button>
      </nav>
    </main>
  );
}
