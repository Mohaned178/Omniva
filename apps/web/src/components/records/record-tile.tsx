'use client';

import type { RecordView } from '@omniva/schemas';
import { useState } from 'react';
import { useCoverPhotoUrl } from '@/components/files/file-queries';
import { TypeArt } from '@/components/art';
import { cn } from '@/lib/utils';

/** The tile's corners, which the picture takes too. */
const TILE_RADIUS = 'rounded-[14px] md:rounded-[18px]';

/**
 * The record's picture in its header: the drawing for its Type, or, once the user has chosen a
 * Cover photo (GLOSSARY.md), that photo cropped to fill the same tile. The drawing stays under
 * the photo, so the box never moves while the photo loads, and it shows again if the photo
 * cannot be shown; the photo is opaque, so a transparent picture hides the drawing. The photo
 * and the drawing are decorative: the title is beside them.
 */
export function RecordTile({ record }: { readonly record: RecordView }) {
  const url = useCoverPhotoUrl(record.coverFileId);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  return (
    <span className="relative flex size-14 shrink-0 md:size-[72px]" data-slot="record-tile">
      <span
        className={cn(
          'border-outline bg-paper-raised shadow-row flex size-full border-2 p-1 md:p-1.5',
          TILE_RADIUS,
        )}
      >
        <TypeArt typeKey={record.typeKey} homeModule={record.homeModule} size="100%" />
      </span>
      {url === null ? null : (
        // A short-lived signed link, not an asset Next.js could optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={url}
          src={url}
          alt=""
          data-slot="record-cover"
          className={cn(
            'border-outline bg-paper-raised absolute inset-0 size-full border-2 object-cover',
            TILE_RADIUS,
            loadedUrl !== url && 'invisible',
          )}
          onLoad={() => {
            setLoadedUrl(url);
          }}
        />
      )}
    </span>
  );
}
