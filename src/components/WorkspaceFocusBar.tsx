import { useLayoutEffect, useRef } from 'react';
import type { PointerEvent } from 'react';
import { AppIcon } from './AppIcon';

function editorHasInputFocus() {
  const active = document.activeElement;
  return active instanceof HTMLElement && active.isContentEditable && Boolean(active.closest('.editor-panel'));
}

// A pointer activation can change the layout without interrupting input or IME composition.
export function preserveEditorFocus(event: PointerEvent<HTMLButtonElement>) {
  if (event.button === 0 && editorHasInputFocus()) event.preventDefault();
}

export function WorkspaceFocusBar({
  panel,
  onBack,
  onEdit,
}: {
  panel: 'editor' | 'preview';
  onBack: (returnToTrigger: boolean) => void;
  onEdit?: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (panel === 'preview' || !editorHasInputFocus()) back.current?.focus({ preventScroll: true });
  }, [panel]);

  return (
    <div className="workspace-focus-bar">
      <button
        ref={back}
        className="workspace-focus-exit"
        type="button"
        onPointerDown={preserveEditorFocus}
        onClick={() => onBack(!editorHasInputFocus())}
      >
        <AppIcon name="chevron-left" />Back
      </button>
      {onEdit && <button className="workspace-focus-edit" type="button" onClick={onEdit}>Edit</button>}
    </div>
  );
}
