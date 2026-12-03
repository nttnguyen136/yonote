import { useEffect, useRef } from 'react';
import { MAX_EXPRESSION_LENGTH } from '../lib/markdownMath.ts';
import './math-expression.css';

export function MathExpression({ source, display = false }: { source: string; display?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const fallback = useRef<HTMLElement>(null);

  useEffect(() => {
    const target = host.current;
    const sourceElement = fallback.current;
    if (!target || !sourceElement || source.length > MAX_EXPRESSION_LENGTH) return;

    let active = true;
    void import('./mathRenderer').then(({ renderEquation }) => {
      if (!active) return;
      renderEquation(source, target, display);
      sourceElement.hidden = true;
      target.hidden = false;
    }).catch(() => {
      if (active) target.replaceChildren();
    });

    return () => {
      active = false;
      target.replaceChildren();
      target.hidden = true;
      sourceElement.hidden = false;
    };
  }, [source, display]);

  const Tag = display ? 'div' : 'span';
  return (
    <Tag className={display ? 'markdown-equation markdown-equation-display' : 'markdown-equation'}>
      <code ref={fallback}>{source}</code>
      <span ref={host} hidden />
    </Tag>
  );
}
