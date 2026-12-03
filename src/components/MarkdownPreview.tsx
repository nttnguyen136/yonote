import { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { rehypeCallouts } from '../lib/markdownCallouts.ts';
import { markdownSchema } from '../lib/markdownMath.ts';
import { rehypeMarkdownStructure, scrollToMarkdownFragment } from '../lib/markdownStructure.ts';
import { CodeBlock } from './CodeBlock';
import { MathExpression } from './MathExpression';
import { MermaidBlock } from './MermaidBlock';
import { PlantUmlBlock } from './PlantUmlBlock';
import './markdown-structure.css';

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
}: {
  content: string;
  theme: 'light' | 'dark';
}) {
  const articleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (articleRef.current) scrollToMarkdownFragment(articleRef.current, window.location.hash);
  }, []);

  return (
    <article ref={articleRef} className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkFrontmatter, remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeSanitize, markdownSchema], rehypeCallouts, rehypeMarkdownStructure]}
        skipHtml
        components={{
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
            if (href?.startsWith('#')) return <a {...props} href={href} />;
            return <a {...props} href={href} target="_blank" rel="noreferrer noopener" />;
          },
          img({ node: _node, src, alt, ...props }) {
            if (!src || !isLocalImage(src)) return alt ? <span>{alt}</span> : null;
            return <img {...props} src={src} alt={alt ?? ''} />;
          },
        }}
      >
        {content || '*Empty note*'}
      </ReactMarkdown>
    </article>
  );
}
