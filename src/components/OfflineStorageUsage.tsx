import { useState } from 'react';

function formatBytes(bytes: number): string {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MiB`;
}

export function OfflineStorageUsage() {
  const [result, setResult] = useState('');

  async function refresh() {
    try {
      const estimate = await navigator.storage?.estimate();
      if (estimate?.usage === undefined || estimate.quota === undefined) {
        setResult('This browser does not provide a storage estimate.');
      } else {
        setResult(`${formatBytes(estimate.usage)} used of about ${formatBytes(estimate.quota)} available to this site.`);
      }
    } catch {
      setResult('The storage estimate is currently unavailable.');
    }
  }

  return (
    <div className="backup-controls">
      <button type="button" className="ghost-button compact" onClick={() => void refresh()}>Storage usage</button>
      {result && <p role="status">{result}</p>}
    </div>
  );
}
