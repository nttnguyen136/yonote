import { useEffect, useState } from 'react';
import { isAttachmentImage } from '../lib/offlineAttachments.ts';
import type { ResolveOfflineAttachment } from '../lib/offlineAttachments.ts';

export function OfflineAttachment({ id, label, image, resolve }: {
  id: string;
  label: string;
  image: boolean;
  resolve?: ResolveOfflineAttachment;
}) {
  const [asset, setAsset] = useState<{ id: string; url: string; name: string; type: string } | null>(null);

  useEffect(() => {
    if (!resolve) return;
    let active = true;
    let objectUrl: string | undefined;
    void resolve(id).then((record) => {
      if (!active || !record) return;
      objectUrl = URL.createObjectURL(new Blob([record.bytes], { type: record.type }));
      setAsset({ id, url: objectUrl, name: record.name, type: record.type });
    }).catch(() => undefined);

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, resolve]);

  if (!resolve || asset?.id !== id) return <span>{label || 'Local attachment'}</span>;
  if (image && isAttachmentImage(asset.type)) return <img src={asset.url} alt={label} />;
  return <a href={asset.url} download={asset.name}>{label || asset.name}</a>;
}
