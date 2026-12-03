import { useEffect, useRef } from 'react';
import { MAX_EXPRESSION_LENGTH } from '../lib/markdownMath.ts';
import './math-expression.css';

export function MathExpression({ source, display = false }: { source: string; display?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const fallback = useRef<HTMLElement>(null);

  useEffect(() => {
    const target = host.current;
    const sourceElement = fallback.current;
    if (!target || !sourceElement) return;
    if (source.length > MAX_EXPRESSION_LENGTH) {
      target.removeAttribute('data-export-pending');
      return;
    }

    let active = true;
    target.setAttribute('data-export-pending', '');
    void import('./mathRenderer').then(({ renderEquation }) => {
      if (!active) return;
      renderEquation(source, target, display);
      sourceElement.hidden = true;
      target.hidden = false;
    }).catch(() => {
      if (active) target.replaceChildren();
    }).finally(() => {
      if (active) target.removeAttribute('data-export-pending');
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
      <span ref={host} hidden data-export-pending={source.length <= MAX_EXPRESSION_LENGTH ? '' : undefined} />
    </Tag>
  );
}
