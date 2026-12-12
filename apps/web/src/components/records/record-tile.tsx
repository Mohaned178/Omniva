'use client';

import type { RecordView } from '@omniva/schemas';
import { useState } from 'react';
import { useCoverPhotoUrl } from '@/components/files/file-queries';
import { AreaTile } from '@/components/ui/area-mark';
import { cn } from '@/lib/utils';

/** The tile's corners, which the picture takes too. */
const TILE_RADIUS = 'rounded-[14px] md:rounded-[18px]';

/**
 * The record's picture in its header (Figma "Record header"): its letter tile, or, once the user
 * has chosen a Cover photo (GLOSSARY.md), that photo cropped to fill the same tile. The tile
 * stays under the photo, so the box never moves while the photo loads, and it shows again if
 * the photo cannot be shown; the photo is opaque, so a transparent picture hides the letter. The photo is decorative: the title is beside it.
 */
export function RecordTile({ record }: { readonly record: RecordView }) {
  const url = useCoverPhotoUrl(record.coverFileId);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  return (
    <span className="relative flex shrink-0">
      <AreaTile
        module={record.homeModule}
        letter={record.title}
        tone="fill"
        className={cn('shadow-row size-14 text-[32px] md:size-[72px] md:text-[44px]', TILE_RADIUS)}
      />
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
