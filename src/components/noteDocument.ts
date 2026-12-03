import { parseMarkdownChart } from '../lib/markdownCharts.ts';
import documentStyles from './note-document.css?raw';

const MAX_DOCUMENT_LENGTH = 24 * 1024 * 1024;
const MAX_IMAGE_SIDE = 1600;
const PENDING = '[data-export-pending], .diagram-loading';
const CONTENT = new Set('a abbr article aside b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i kbd li mark nav ol p pre s section small span strong sub summary sup table tbody td th thead tr ul'.split(' '));
const MATH = new Set('math semantics annotation mrow mi mn mo mtext mspace ms mfrac msqrt mroot msub msup msubsup munder mover munderover mtable mtr mtd mpadded mphantom menclose mstyle'.split(' '));
const ATTRIBUTES = ['class', 'id', 'title', 'lang', 'dir', 'scope', 'aria-label', 'colspan', 'rowspan', 'start', 'align'];
const MATH_ATTRIBUTES = ['display', 'encoding', 'mathvariant', 'stretchy', 'fence', 'separator', 'accent', 'accentunder', 'lspace', 'rspace', 'width', 'height', 'depth', 'voffset', 'columnalign', 'columnspacing', 'rowspacing', 'displaystyle', 'scriptlevel', 'minsize', 'maxsize', 'notation'];
const FRACTION_THICKNESS = /^(?:(?:\d+(?:\.\d+)?|\.\d+)(?:em|ex|rem|px|pt|%)?|thin|medium|thick)$/;
const MATH_NS = 'http://www.w3.org/1998/Math/MathML';

function waitForPreview(article: HTMLElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const check = () => {
      if (!article.querySelector(PENDING) && [...article.querySelectorAll('img')].every((img) => img.complete)) {
        finish(resolve);
      }
    };
    const abort = () => finish(() => reject(signal.reason));
    const observer = new MutationObserver(check);
    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error('The preview is still rendering. Try exporting again when it is ready.')));
    }, 16_000);
    function finish(callback: () => void) {
      observer.disconnect();
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      article.removeEventListener('load', check, true);
      article.removeEventListener('error', check, true);
      callback();
    }
    observer.observe(article, { subtree: true, childList: true, attributes: true });
    signal.addEventListener('abort', abort, { once: true });
    article.addEventListener('load', check, true);
    article.addEventListener('error', check, true);
    check();
  });
}

function makeImage(output: Document, url: string, description: string, background?: string) {
  const image = output.createElement('img');
  image.src = url;
  image.alt = description;
  if (background) image.style.backgroundColor = background;
  return image;
}

function rasterImage(source: HTMLImageElement): string | undefined {
  if (!source.src.startsWith('blob:') || !source.naturalWidth || !source.naturalHeight) return;
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return;
  try {
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return;
  }
}

function safeLink(value: string): boolean {
  if (value.startsWith('#')) return true;
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function copyPreview(article: HTMLElement, output: Document, signal: AbortSignal) {
  const container = output.createElement('article');
  const charts: { source: string; image: HTMLImageElement }[] = [];
  let totalImageLength = 0;
  const background = getComputedStyle(article).getPropertyValue('--surface').trim();
  function countImage(url: string) {
    totalImageLength += url.length;
    if (totalImageLength > MAX_DOCUMENT_LENGTH) throw new Error('Embedded images exceed the 24 MiB export limit.');
  }

  function image(url: string, label: string, color?: string) {
    countImage(url);
    return makeImage(output, url, label, color);
  }

  function copy(node: Node, parent: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(output.createTextNode(node.textContent ?? ''));
      return;
    }
    if (!(node instanceof Element) || node.hasAttribute('hidden')
      || node.matches('button, .markdown-code-toolbar, .markdown-heading-anchor, .katex-html, [data-export-stale]')) return;

    const tag = node.localName;
    if (node instanceof HTMLElement && node.classList.contains('markdown-chart-plot') && node.dataset.chartSource) {
      const chartImage = output.createElement('img');
      chartImage.alt = node.dataset.chartLabel || 'Chart';
      charts.push({ source: node.dataset.chartSource, image: chartImage });
      parent.appendChild(chartImage);
      return;
    }
    if (tag === 'svg' && node.parentElement?.classList.contains('mermaid-diagram')) {
      const svg = new XMLSerializer().serializeToString(node);
      parent.appendChild(image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), 'Mermaid diagram', background));
      return;
    }
    if (node instanceof HTMLImageElement) {
      const url = rasterImage(node);
      parent.appendChild(url ? image(url, node.alt) : output.createTextNode(node.alt || 'Image omitted'));
      return;
    }
    if (node instanceof HTMLInputElement && node.type === 'checkbox') {
      parent.appendChild(output.createTextNode(node.checked ? '☑ ' : '☐ '));
      return;
    }

    const math = node.namespaceURI === MATH_NS;
    if (!(math ? MATH : CONTENT).has(tag)) return;
    // Keep native MathML for detached equations without embedding KaTeX's font set.
    const element = math ? output.createElementNS(MATH_NS, tag) : output.createElement(tag);
    for (const name of math ? MATH_ATTRIBUTES : ATTRIBUTES) {
      const value = node.getAttribute(name);
      if (value !== null) element.setAttribute(name, value);
    }
    if (math && tag === 'mfrac') {
      const thickness = node.getAttribute('linethickness');
      if (thickness && FRACTION_THICKNESS.test(thickness)) element.setAttribute('linethickness', thickness);
    }
    if (tag === 'a') {
      const href = node.getAttribute('href');
      if (href && safeLink(href)) element.setAttribute('href', href);
    }
    if (tag === 'details') element.setAttribute('open', '');
    if (node.classList.contains('katex-mathml')) element.removeAttribute('class');
    parent.appendChild(element);
    for (const child of node.childNodes) copy(child, element);
  }

  for (const child of article.childNodes) copy(child, container);
  async function embedCharts() {
    if (!charts.length) return;
    const { createChartSnapshot, readChartColors } = await import('./markdownChartRenderer');
    signal.throwIfAborted();
    const colors = readChartColors(article);
    for (const { source, image: chartImage } of charts) {
      signal.throwIfAborted();
      let url: string;
      try {
        url = createChartSnapshot(parseMarkdownChart(source), colors);
      } catch {
        chartImage.replaceWith(output.createTextNode(`${chartImage.alt}: image unavailable`));
        continue;
      }
      countImage(url);
      chartImage.src = url;
      // Give the browser a chance to deliver note changes and cancellation between snapshots.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  return { container, embedCharts };
}

export async function createNoteDocument(article: HTMLElement, title: string, signal: AbortSignal): Promise<string> {
  await waitForPreview(article, signal);
  signal.throwIfAborted();

  const output = document.implementation.createHTMLDocument(title);
  output.documentElement.lang = document.documentElement.lang || 'en';
  const encoding = output.createElement('meta');
  encoding.setAttribute('charset', 'utf-8');
  const policy = output.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
  output.head.prepend(encoding, policy);
  const viewport = output.createElement('meta');
  viewport.name = 'viewport';
  viewport.content = 'width=device-width, initial-scale=1';
  const styles = output.createElement('style');
  styles.textContent = documentStyles;
  output.head.append(viewport, styles);
  const heading = output.createElement('h1');
  heading.className = 'document-title';
  heading.textContent = title;
  const { container, embedCharts } = copyPreview(article, output, signal);
  await embedCharts();
  signal.throwIfAborted();
  output.body.append(heading, container);

  const html = '<!doctype html>\n' + output.documentElement.outerHTML;
  if (new Blob([html]).size > MAX_DOCUMENT_LENGTH) throw new Error('The note exceeds the 24 MiB export limit.');
  return html;
}
