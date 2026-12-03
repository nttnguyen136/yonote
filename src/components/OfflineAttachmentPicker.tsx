import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { readOfflineAttachment } from '../lib/offlineAttachments.ts';
import type { OfflineAttachment } from '../lib/offlineAttachments.ts';

export function OfflineAttachmentPicker({ onAttach }: { onAttach: (attachment: OfflineAttachment) => Promise<void> }) {
  const picker = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const { currentTarget } = event;
    const file = currentTarget.files?.[0];
    currentTarget.value = '';
    if (!file || pending) return;
    setPending(true);
    setError('');
    try {
      await onAttach(await readOfflineAttachment(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to attach the file.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <input ref={picker} type="file" hidden onChange={(event) => void attach(event)} />
      <button className="icon-button" type="button" disabled={pending} onClick={() => picker.current?.click()}>Attach file</button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
