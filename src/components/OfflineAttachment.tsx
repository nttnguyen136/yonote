import { useEffect, useState } from 'react';
import { isAttachmentImage } from '../lib/offlineAttachments.ts';
import type { ResolveOfflineAttachment } from '../lib/offlineAttachments.ts';

export function OfflineAttachment({ id, label, image, resolve }: {
  id: string;
  label: string;
  image: boolean;
  resolve?: ResolveOfflineAttachment;
}) {
  const [attachment, setAttachment] = useState<{
    id: string;
    asset: { url: string; name: string; type: string } | null;
  } | null>(null);

  useEffect(() => {
    if (!resolve) return;
    let active = true;
    let objectUrl: string | undefined;
    void resolve(id).then((record) => {
      if (!active) return;
      if (!record) {
        setAttachment({ id, asset: null });
        return;
      }
      objectUrl = URL.createObjectURL(new Blob([record.bytes], { type: record.type }));
      setAttachment({ id, asset: { url: objectUrl, name: record.name, type: record.type } });
    }).catch(() => {
      if (active) setAttachment({ id, asset: null });
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, resolve]);

  const asset = resolve && attachment?.id === id ? attachment.asset : null;
  if (!asset) return (
    <span data-export-pending={resolve && attachment?.id !== id ? '' : undefined}>{label || 'Local attachment'}</span>
  );
  if (image && isAttachmentImage(asset.type)) return <img src={asset.url} alt={label} />;
  return <a href={asset.url} download={asset.name}>{label || asset.name}</a>;
}
