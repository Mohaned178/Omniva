import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface NoticeStripBase {
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  /** `alert` for a problem that needs saying at once; none for a notice that can wait. */
  readonly role?: 'alert';
}

/** What the strip's circle holds: a line icon, or a count of what the words are about. */
type NoticeStripMark =
  | { readonly icon: LucideIcon; readonly count?: never }
  | { readonly count: number; readonly icon?: never };

/**
 * A sunflower strip that says one thing and offers one way forward: a circle with an icon (or a
 * count, as the Inbox nudge has), words, and one action (a link or a button, passed in). Figma
 * "Inbox reminder". A count is read as the first word of the sentence, so the words after it
 * start from what is counted: "things are waiting in your Inbox".
 */
export function NoticeStrip({
  icon: Icon,
  count,
  action,
  children,
  className,
  role,
}: NoticeStripBase & NoticeStripMark) {
  return (
    <div
      data-slot="notice-strip"
      role={role}
      className={cn(
        'bg-area-assets-tint border-border flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 px-[18px] py-3.5',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'bg-area-assets border-outline flex size-7 shrink-0 items-center justify-center rounded-full border-2',
          count !== undefined && 'text-label shadow-card',
        )}
      >
        {Icon === undefined ? (
          count
        ) : (
          <Icon aria-hidden="true" focusable="false" size={15} strokeWidth={1.75} />
        )}
      </span>
      <p className="min-w-48 flex-1 text-[length:var(--text-body)]">
        {count === undefined ? null : <span className="sr-only">{count} </span>}
        {children}
      </p>
      {action === undefined ? null : (
        <span className="text-primary-text text-[length:var(--text-label)] font-bold">
          {action}
        </span>
      )}
    </div>
  );
}
