export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ATTACHMENT_ROOT = '/__yonote/local-attachments/';
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const IMAGE_TYPES = new Set(['image/avif', 'image/gif', 'image/jpeg', 'image/png', 'image/webp']);

export interface OfflineAttachment {
  id: string;
  name: string;
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
  createdAt: number;
}

export type ResolveOfflineAttachment = (id: string) => Promise<OfflineAttachment | undefined>;

export function isAttachmentImage(type: string): boolean {
  return IMAGE_TYPES.has(type);
}

export function localAttachmentId(url: string | undefined): string | null {
  if (!url?.startsWith(ATTACHMENT_ROOT)) return null;
  const id = url.slice(ATTACHMENT_ROOT.length);
  return UUID.test(id) ? id.toLowerCase() : null;
}

export function isLocalAttachmentReference(url: string | undefined): boolean {
  return url?.startsWith(ATTACHMENT_ROOT) ?? false;
}

export function attachmentMarkdown(attachment: OfflineAttachment): string {
  const label = attachment.name.replace(/[\p{Cc}]/gu, ' ').replace(/[\\[\]*_`<>&]/g, '\\$&');
  return `${isAttachmentImage(attachment.type) ? '!' : ''}[${label}](${ATTACHMENT_ROOT}${attachment.id})`;
}

export async function readOfflineAttachment(file: Pick<File, 'name' | 'type' | 'size' | 'arrayBuffer'>): Promise<OfflineAttachment> {
  if (!file.size || file.size > MAX_ATTACHMENT_BYTES) throw new Error('Choose a file between 1 byte and 10 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength !== file.size) throw new Error('The selected file changed while it was being read.');

  return {
    id: crypto.randomUUID(),
    name: file.name.replace(/[\\/\p{Cc}]/gu, '_').trim().slice(0, 200) || 'attachment',
    type: file.type.toLowerCase() || 'application/octet-stream',
    bytes,
    createdAt: Date.now(),
  };
}
