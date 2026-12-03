import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { RootContent } from 'hast';
import { highlightCode } from '../lib/codeHighlight';

function renderTokens(tokens: RootContent[]) {
  return tokens.map((token, index): ReactNode => {
    if (token.type === 'text') return token.value;
    if (token.type !== 'element') return null;

    const classes = token.properties.className;
    return (
      <span key={index} className={Array.isArray(classes) ? classes.join(' ') : undefined}>
        {renderTokens(token.children)}
      </span>
    );
  });
}

export default function HighlightedCode({ source, language }: { source: string; language: string }) {
  const tokens = useMemo(() => highlightCode(source, language), [source, language]);
  return tokens ? renderTokens(tokens) : source;
}
