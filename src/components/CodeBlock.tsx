import { lazy, Suspense, useState } from 'react';
import './markdown-code.css';

const HighlightedCode = lazy(() => import('./HighlightedCode').catch(() => ({
  default: ({ source }: { source: string }) => source,
})));

export function CodeBlock({ source, language }: { source: string; language?: string }) {
  const [copyResult, setCopyResult] = useState<{ source: string; message: string } | null>(null);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(source);
      setCopyResult({ source, message: 'Code copied' });
    } catch {
      setCopyResult({ source, message: 'Could not copy code' });
    }
  }

  return (
    <div className="markdown-code-block">
      <div className="markdown-code-toolbar">
        {language && <span className="markdown-code-language">{language}</span>}
        <span role="status">{copyResult?.source === source ? copyResult.message : ''}</span>
        <button type="button" onClick={copyCode}>Copy code</button>
      </div>
      <pre tabIndex={0}>
        <code className={language ? `language-${language}` : undefined}>
          {language ? (
            <Suspense fallback={source}>
              <HighlightedCode source={source} language={language} />
            </Suspense>
          ) : source}
        </code>
      </pre>
    </div>
  );
}
