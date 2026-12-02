import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { ThemePreference } from '../lib/types';
import { ThemeSelect } from './ThemeSelect';
import { BrandMark } from './BrandMark';
import { AppIcon } from './AppIcon';

interface Props {
  onUnlock: (key: string) => Promise<void>;
  onOffline: () => void;
  theme: ThemePreference;
  onThemeChange: (value: ThemePreference) => void;
  canInstall: boolean;
  onInstall: () => Promise<void>;
  startAtCloud: boolean;
  message: string;
}

export function UnlockScreen({ onUnlock, onOffline, theme, onThemeChange, canInstall, onInstall, startAtCloud, message }: Props) {
  const [cloud, setCloud] = useState(startAtCloud);
  const [online, setOnline] = useState(navigator.onLine);
  const [key, setKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!key || busy) return;
    setBusy(true);
    setError('');
    try { await onUnlock(key); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t reach the cloud. Try again.'); }
    finally { setBusy(false); }
  }
  return <main className="storage-page">
    <header className="storage-header">
      <div className="brand"><BrandMark /><strong>YONOTE</strong></div>
      <div className="unlock-tools"><ThemeSelect compact value={theme} onChange={onThemeChange} />
        {canInstall ? <button className="ghost-button" onClick={onInstall}>Install app</button> : <span role="status">App installed</span>}
      </div>
    </header>
    <div className="storage-body">
      {cloud ? <form className="storage-form" onSubmit={submit} aria-busy={busy}>
        <button type="button" className="back-choice" disabled={busy} onClick={() => { setCloud(false); setKey(''); setVisible(false); setError(''); }}>← Back to storage choices</button>
        <h1>Cloud workspace</h1><p>Enter your access key to open notes stored in the cloud.</p>
        <label htmlFor="access-key">Access key</label>
        <div className="access-key-field"><input id="access-key" autoFocus autoComplete="current-password" maxLength={512}
          type={visible ? 'text' : 'password'} value={key} onChange={e => setKey(e.target.value)}
          aria-describedby={error ? "key-help key-error" : "key-help"} aria-invalid={Boolean(error)} placeholder="Enter access key" />
          <button type="button" className="key-visibility-button" aria-label={visible ? 'Hide access key' : 'Show access key'} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button></div>
        <p id="key-help">The key is used for this session only.</p>
        {error && <div id="key-error" className="form-error" role="alert">{error}</div>}
        <button className="primary-button" disabled={!key || busy || !online}>{busy ? 'Opening workspace…' : 'Open cloud notes'}</button>
      </form> : <>
        <h1>Choose where to save</h1><p>Choose a workspace for your Markdown notes.</p>
        {message && <p className="storage-notice" role="status">{message}</p>}
        <div className="storage-choices">
          <section><AppIcon name="offline" /><h2>This browser</h2><p>Save notes and diagrams in this browser. No access key needed.</p>
            <button className="primary-button" onClick={onOffline}>Open private notes</button></section>
          <section><AppIcon name="cloud" /><h2>Cloud workspace</h2><p>Save notes to the cloud. An access key and internet connection are required.</p>
            <button className="ghost-button" disabled={!online} onClick={() => setCloud(true)}>Open cloud notes</button></section>
        </div>
      </>}
      {!online && <p role="status">You’re offline. You can open notes saved in this browser.</p>}
    </div>
  </main>;
}
