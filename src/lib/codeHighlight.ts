import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import { createLowlight } from 'lowlight';

const highlighter = createLowlight({ bash, css, javascript, json, markdown, python, sql, typescript, xml });
highlighter.registerAlias({ bash: 'shell' });

const MAX_HIGHLIGHT_LENGTH = 16_000;

export function highlightCode(source: string, language: string) {
  if (source.length > MAX_HIGHLIGHT_LENGTH || !highlighter.registered(language)) return null;

  try {
    return highlighter.highlight(language, source).children;
  } catch {
    return null;
  }
}
