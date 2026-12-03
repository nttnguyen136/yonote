import type { Root, RootContent } from 'mdast';
import remarkFrontmatter from 'remark-frontmatter';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { createLocalMarkdownPreview, validateMarkdownFile } from './markdownImport.ts';
import type { LocalMarkdownPreview } from './markdownImport.ts';
import { localAttachmentId } from './offlineAttachments.ts';
import type { OfflineAttachment } from './offlineAttachments.ts';
import type { Note } from './types.ts';

export const MARKDOWN_BATCH_BYTE_LIMIT = 64 * 1024 * 1024;

type MarkdownFile = Pick<File, 'name' | 'size' | 'arrayBuffer'>;
type MarkdownNote = Pick<Note, 'id' | 'title' | 'content'>;

export interface BulkMarkdownImport {
  accepted: LocalMarkdownPreview[];
  rejected: Array<{ fileName: string; reason: string }>;
}

export interface ExportedDiagramSources {
  liveMermaidSource: string;
  liveUmlSource: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export async function prepareBulkMarkdownImport(
  files: readonly MarkdownFile[],
  importedAt = Date.now(),
): Promise<BulkMarkdownImport> {
  const accepted: LocalMarkdownPreview[] = [];
  const rejected: BulkMarkdownImport['rejected'] = [];
  let acceptedBytes = 0;

  for (const file of files) {
    const validation = validateMarkdownFile(file);
    if (!validation.valid) {
      rejected.push({ fileName: file.name, reason: validation.error });
      continue;
    }
    if (acceptedBytes + file.size > MARKDOWN_BATCH_BYTE_LIMIT) {
      rejected.push({ fileName: file.name, reason: 'This file would exceed the 64 MiB batch limit.' });
      continue;
    }

    let buffer: ArrayBuffer;
    try {
      buffer = await file.arrayBuffer();
    } catch {
      rejected.push({ fileName: file.name, reason: 'Unable to read this file.' });
      continue;
    }
    if (buffer.byteLength !== file.size) {
      rejected.push({ fileName: file.name, reason: 'This file changed while it was being read.' });
      continue;
    }

    let content: string;
    try {
      content = textDecoder.decode(buffer);
    } catch {
      rejected.push({ fileName: file.name, reason: 'This file is not valid UTF-8.' });
      continue;
    }

    accepted.push(createLocalMarkdownPreview(file.name, content, importedAt));
    acceptedBytes += buffer.byteLength;
  }

  return { accepted, rejected };
}

const WINDOWS_DEVICE_NAME = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])(?:\.|$)/i;

function fileStem(title: string, byteLimit = 220): string {
  const cleaned = title
    .normalize('NFC')
    .replace(/[\\/<>:"|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '-')
    .trim()
    .replace(/^\.+|[.\s]+$/g, '');
  // Leave room below a 255-byte component limit for collision suffixes and ".md".
  const { read } = textEncoder.encodeInto(cleaned, new Uint8Array(byteLimit));
  const stem = cleaned.slice(0, read).replace(/[.\s]+$/g, '') || 'note';
  return WINDOWS_DEVICE_NAME.test(stem) ? `_${stem}` : stem;
}

const markdownParser = unified().use(remarkParse).use(remarkFrontmatter);

function makeAttachmentLinksPortable(source: string, paths: ReadonlyMap<string, string>): string {
  if (!paths.size || !source.includes('/__yonote/local-attachments/')) return source;
  const edits: Array<{ offset: number; length: number; value: string }> = [];

  function visit(node: Root | RootContent) {
    if (node.type === 'link' || node.type === 'image' || node.type === 'definition') {
      const id = localAttachmentId(node.url);
      const path = id && paths.get(id);
      const from = node.position?.start.offset;
      const to = node.position?.end.offset;
      if (path && from !== undefined && to !== undefined) {
        const raw = source.slice(from, to);
        const start = node.type === 'definition' ? raw.indexOf(']:') + 2 : raw.lastIndexOf('](') + 2;
        const offset = raw.indexOf(node.url, start);
        if (offset >= 0) edits.push({ offset: from + offset, length: node.url.length, value: path });
      }
    }
    if ('children' in node) node.children.forEach(visit);
  }

  visit(markdownParser.parse(source));
  for (const { offset, length, value } of edits.sort((a, b) => b.offset - a.offset)) {
    source = `${source.slice(0, offset)}${value}${source.slice(offset + length)}`;
  }
  return source;
}

export function createMarkdownZipEntries(
  notes: readonly MarkdownNote[],
  diagrams?: ExportedDiagramSources,
  attachments: readonly OfflineAttachment[] = [],
): Record<string, Uint8Array<ArrayBuffer>> {
  if (notes.length + attachments.length + (diagrams ? 2 : 0) > 65_535) {
    throw new Error('The workspace has too many entries for a single ZIP file.');
  }
  const sorted = [...notes].sort((left, right) => left.id < right.id ? -1 : Number(left.id > right.id));
  const entries: Record<string, Uint8Array<ArrayBuffer>> = Object.create(null);
  const usedNames = new Set<string>();
  const nextSuffix = new Map<string, number>();
  let totalBytes = 0;

  function addEntry(path: string, source: string | Uint8Array<ArrayBuffer>): void {
    if (source.length > MARKDOWN_BATCH_BYTE_LIMIT - totalBytes) {
      throw new Error('The workspace exceeds the 64 MiB ZIP export limit.');
    }
    const bytes = typeof source === 'string' ? textEncoder.encode(source) : source;
    totalBytes += bytes.byteLength;
    if (totalBytes > MARKDOWN_BATCH_BYTE_LIMIT) {
      throw new Error('The workspace exceeds the 64 MiB ZIP export limit.');
    }
    entries[path] = bytes;
  }

  const paths = new Map<string, string>();
  for (const attachment of [...attachments].sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id))) {
    const id = localAttachmentId(`/__yonote/local-attachments/${attachment.id}`);
    if (!id || paths.has(id)) throw new Error('An attachment has an invalid or duplicate ID.');
    const filename = `${id}-${fileStem(attachment.name, 190)}`;
    addEntry(`attachments/${filename}`, attachment.bytes);
    paths.set(id, `../attachments/${encodeURIComponent(filename)}`);
  }

  for (const note of sorted) {
    const stem = fileStem(note.title);
    const canonicalStem = stem.toLowerCase();
    let filename = `${stem}.md`;
    let suffix = nextSuffix.get(canonicalStem) ?? 2;
    while (usedNames.has(filename.toLowerCase())) {
      filename = `${stem}-${suffix}.md`;
      suffix += 1;
    }
    nextSuffix.set(canonicalStem, suffix);
    usedNames.add(filename.toLowerCase());
    addEntry(`notes/${filename}`, makeAttachmentLinksPortable(note.content, paths));
  }

  if (diagrams) {
    addEntry('diagrams/mermaid.mmd', diagrams.liveMermaidSource);
    addEntry('diagrams/plantuml.puml', diagrams.liveUmlSource);
  }
  return entries;
}

export async function exportMarkdownZip(
  notes: readonly MarkdownNote[],
  diagrams?: ExportedDiagramSources,
  attachments?: readonly OfflineAttachment[],
): Promise<Uint8Array<ArrayBuffer>> {
  const entries = createMarkdownZipEntries(notes, diagrams, attachments);
  const { zip } = await import('fflate');
  // ZIP stores a local DOS timestamp. A fixed local date is byte-identical across zones.
  const mtime = new Date(1980, 0, 1);
  return new Promise((resolve, reject) => {
    zip(entries, { level: 1, mtime }, (error, output) => {
      if (error) reject(error);
      else resolve(output);
    });
  });
}
