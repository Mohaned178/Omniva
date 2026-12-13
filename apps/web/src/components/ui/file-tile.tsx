import type { StoredFile } from '@omniva/schemas';
import { Loader, ShieldCheck, ShieldX } from '@/components/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Words = {
  /** "Checking for malware…" */
  readonly scanning: string;
  /** "Scanned, safe" */
  readonly scannedSafe: string;
  /** "Rejected" */
  readonly rejected: string;
};

/** "pdf" and "jpeg" read as PDF and JPG; any other extension shows as itself, up to four letters. */
export function fileTag(name: string): string {
  const extension = name.includes('.') ? (name.split('.').pop() ?? '') : '';
  const lower = extension.toLowerCase();
  if (lower === 'jpeg') return 'JPG';
  return lower === '' ? 'FILE' : lower.slice(0, 4).toUpperCase();
}

/**
 * A file on a record: a PDF/JPG tag, its name and size, and where its malware scan stands. The
 * state is icon and words, never colour alone. Pass the words from the page's messages.
 */
export function FileTile({
  name,
  sizeText,
  status,
  words,
  actions,
  className,
}: {
  readonly name: string;
  /** The size already formatted ("220 KB"). */
  readonly sizeText: string;
  readonly status: StoredFile['status'];
  readonly words: Words;
  /** Preview and download controls, after the text. */
  readonly actions?: ReactNode;
  readonly className?: string;
}) {
  const rejected = status === 'infected';
  return (
    <div
      data-slot="file-tile"
      data-status={status}
      className={cn(
        'bg-paper-raised flex items-center gap-3 rounded-md border-2 px-3 py-2.5',
        rejected ? 'border-destructive' : 'border-border',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'border-outline text-eyebrow flex h-9 w-7 shrink-0 items-end justify-center rounded-[5px] border pb-0.5 font-extrabold',
          rejected ? 'bg-destructive-tint text-destructive' : 'bg-muted text-muted-foreground',
        )}
      >
        {fileTag(name)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-label truncate">{name}</span>
        <FileStatusLine sizeText={sizeText} status={status} words={words} />
      </div>
      {actions === undefined ? null : <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

function FileStatusLine({
  sizeText,
  status,
  words,
}: {
  readonly sizeText: string;
  readonly status: StoredFile['status'];
  readonly words: Words;
}) {
  if (status === 'infected') {
    return (
      <span className="text-secondary text-destructive flex items-center gap-1 font-bold">
        <ShieldX aria-hidden="true" focusable="false" size={14} className="shrink-0" />
        {words.rejected}
      </span>
    );
  }
  const Icon = status === 'scanning' ? Loader : ShieldCheck;
  return (
    <span className="text-secondary text-muted-foreground flex items-center gap-1">
      <Icon aria-hidden="true" focusable="false" size={14} className="shrink-0" />
      <span>
        {sizeText} · {status === 'scanning' ? words.scanning : words.scannedSafe}
      </span>
    </span>
  );
}
