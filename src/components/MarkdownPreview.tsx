import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { rehypeCallouts } from '../lib/markdownCallouts.ts';
import { markdownSchema } from '../lib/markdownMath.ts';
import { rehypeMarkdownStructure, scrollToMarkdownFragment } from '../lib/markdownStructure.ts';
import { rehypeMarkdownTasks, setMarkdownTaskChecked } from '../lib/markdownTasks.ts';
import { isLocalAttachmentReference, localAttachmentId } from '../lib/offlineAttachments.ts';
import type { ResolveOfflineAttachment } from '../lib/offlineAttachments.ts';
import { CodeBlock } from './CodeBlock';
import { MathExpression } from './MathExpression';
import { OfflineAttachment } from './OfflineAttachment';
import { MermaidBlock } from './MermaidBlock';
import { PlantUmlBlock } from './PlantUmlBlock';
import { NoteExportControls } from './NoteExportControls';
import './markdown-structure.css';

const MarkdownChartBlock = lazy(() => import('./MarkdownChartBlock').catch(() => ({
  default: () => <p className="diagram-error" role="status">Unable to load the chart renderer.</p>,
})));

function isLocalImage(source: string): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const url = new URL(source, window.location.href);
    const path = decodeURIComponent(url.pathname);
    return url.origin === window.location.origin && !/^\/api(?:\/|$)/i.test(path);
  } catch {
    return false;
  }
}

export function MarkdownPreview({
  content,
  theme,
  onTaskChange,
  resolveAttachment,
  exportTitle,
}: {
  content: string;
  theme: 'light' | 'dark';
  onTaskChange?: (nextContent: string, expectedContent: string) => void;
  resolveAttachment?: ResolveOfflineAttachment;
  exportTitle?: string;
}) {
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const article = articleRef.current;
    if (!article || !window.location.hash) return;
    if (article.getClientRects().length > 0) {
      scrollToMarkdownFragment(article, window.location.hash);
      return;
    }

    const observer = new ResizeObserver(() => {
      if (article.getClientRects().length === 0) return;
      observer.disconnect();
      scrollToMarkdownFragment(article, window.location.hash);
    });
    observer.observe(article);
    return () => observer.disconnect();
  }, []);

  const taskState = useRef({ content, onTaskChange });
  taskState.current = { content, onTaskChange };
  const interactiveTasks = Boolean(onTaskChange);
  // Keep fence and attachment components mounted when other workspace state changes.
  const components = useMemo<Components>(() => ({
    details({ node: _node, className, ...props }) {
      if (className !== 'markdown-toc') return <details className={className} {...props} />;
      return (
        <details
          className={className}
          {...props}
          onClick={(event) => {
            if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.target instanceof Element && event.target.closest('a[href^="#"]')) {
              event.currentTarget.open = false;
            }
          }}
          onKeyDown={(event) => {
            const details = event.currentTarget;
            if (event.key !== 'Escape' || !details.open) return;
            event.preventDefault();
            details.open = false;
            details.querySelector('summary')?.focus();
          }}
        />
      );
    },
    pre({ node, children, ...props }) {
      const code = node?.children[0];
      if (code?.type !== 'element' || code.tagName !== 'code') {
        return <pre {...props}>{children}</pre>;
      }

      const classes = Array.isArray(code.properties.className) ? code.properties.className : [];
      const languageClass = classes.find((name) => typeof name === 'string' && name.startsWith('language-'));
      const language = typeof languageClass === 'string' ? languageClass.slice(9).toLowerCase() : undefined;
      const source = code.children.map((child) => child.type === 'text' ? child.value : '').join('').replace(/\n$/, '');

      if (classes.includes('math-display')) return <MathExpression source={source} display />;
      if (language === 'chart') {
        return (
          <Suspense fallback={<p data-export-pending="">Loading chart…</p>}>
            <MarkdownChartBlock source={source} />
          </Suspense>
        );
      }
      if (language === 'mermaid') return <MermaidBlock source={source} theme={theme} />;
      if (language === 'plantuml' || language === 'puml') return <PlantUmlBlock source={source} theme={theme} />;
      return <CodeBlock source={source} language={language} />;
    },
    code({ node: _node, className, children, ...props }) {
      if (className?.split(/\s+/).includes('math-inline')) {
        return <MathExpression source={String(children)} />;
      }

      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    },
    a({ node: _node, href, ...props }) {
      if (isLocalAttachmentReference(href)) {
        const id = localAttachmentId(href);
        return id
          ? <OfflineAttachment id={id} label={String(props.children ?? '')} image={false} resolve={resolveAttachment} />
          : <span>{props.children}</span>;
      }
      if (href?.startsWith('#')) return <a {...props} href={href} />;
      return <a {...props} href={href} target="_blank" rel="noreferrer noopener" />;
    },
    img({ node: _node, src, alt, ...props }) {
      if (isLocalAttachmentReference(src)) {
        const id = localAttachmentId(src);
        return id
          ? <OfflineAttachment id={id} label={alt ?? ''} image resolve={resolveAttachment} />
          : <span>{alt}</span>;
      }
      if (!src || !isLocalImage(src)) return alt ? <span>{alt}</span> : null;
      return <img {...props} src={src} alt={alt ?? ''} />;
    },
    input({ node, type, checked, disabled, ...props }) {
      const offset = node?.data?.taskMarkerOffset;
      const label = node?.data?.taskLabel;
      const name = typeof label === 'string' && label ? label : 'Task';
      if (!interactiveTasks || type !== 'checkbox' || typeof offset !== 'number') {
        return <input {...props} type={type} checked={checked} disabled={disabled} aria-label={name} />;
      }
      return (
        <input
          {...props}
          className="markdown-task-checkbox"
          type="checkbox"
          checked={checked}
          aria-label={name}
          onChange={(event) => {
            const { content: source, onTaskChange: onChange } = taskState.current;
            const next = setMarkdownTaskChecked(source, offset, event.currentTarget.checked);
            if (next !== null && next !== source) onChange?.(next, source);
          }}
        />
      );
    },
  }), [theme, resolveAttachment, interactiveTasks]);

  const preview = (
    <article ref={articleRef} className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkFrontmatter, remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeSanitize, markdownSchema], rehypeCallouts, rehypeMarkdownStructure, rehypeMarkdownTasks]}
        skipHtml
        components={components}
      >
        {content || '*Empty note*'}
      </ReactMarkdown>
    </article>
  );

  if (exportTitle === undefined) return preview;
  return (
    <>
      <NoteExportControls article={articleRef} content={content} theme={theme} title={exportTitle} />
      {preview}
    </>
  );
}
