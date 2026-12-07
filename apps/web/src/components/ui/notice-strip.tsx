import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A sunflower strip that says one thing and offers one way forward: an icon, words, and one
 * action (a link or a button, passed in). Figma "Inbox reminder".
 */
export function NoticeStrip({
  icon: Icon,
  action,
  children,
  className,
}: {
  readonly icon: LucideIcon;
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      data-slot="notice-strip"
      className={cn(
        'bg-area-assets-tint border-border flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 px-[18px] py-3.5',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="bg-area-assets border-outline flex size-7 shrink-0 items-center justify-center rounded-full border-2"
      >
        <Icon aria-hidden="true" focusable="false" size={15} strokeWidth={1.75} />
      </span>
      <p className="min-w-0 flex-1 text-[length:var(--text-body)]">{children}</p>
      {action === undefined ? null : (
        <span className="text-primary-text text-[length:var(--text-label)] font-bold">
          {action}
        </span>
      )}
    </div>
  );
}
