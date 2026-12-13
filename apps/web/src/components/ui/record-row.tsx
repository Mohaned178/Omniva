import type { LifeModule } from '@omniva/schemas';
import { Bell } from '@/components/icons';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { AreaTile } from './area-mark';

/**
 * One record in a list: a table row on desktop and a stacked card on a phone, laid out by CSS from
 * one set of elements. The whole row is the link to the record. Every field after the title is
 * optional, so Inbox, Recurring and search show only what they have.
 */
export function RecordRow({
  href,
  module,
  letter,
  title,
  secondLine,
  when,
  exactDate,
  amount,
  reminder,
  status,
  isCompact = false,
  isWrapping = false,
  className,
}: {
  readonly href: string;
  readonly module: LifeModule;
  readonly letter: string;
  readonly title: string;
  /** An id for the title, so buttons beside the row can be described by it. */
  /** "Documents · expires 14 Jan 2027". Text, or text with a part of its own. */
  readonly secondLine?: ReactNode;
  /** The date in relative words ("in 9 days"). */
  readonly when?: string;
  /** The exact date ("14 January 2027"), read out with the relative words. */
  readonly exactDate?: string;
  /** Money, worded as expected, never paid ("€412 expected"). */
  readonly amount?: string;
  /** "Reminder 2 weeks before". */
  readonly reminder?: string;
  /** A status pill. */
  readonly status?: ReactNode;
  /**
   * Keeps a phone row to one line: the title, its second line and the status pill. The relative
   * date is then spoken but not shown, as the second line already carries the date.
   */
  readonly isCompact?: boolean;
  /** Shows the title and second line in full, on as many lines as they need, never cut off. */
  readonly isWrapping?: boolean;
  readonly className?: string;
}) {
  const hasExtras = [when, amount, reminder, status].some((value) => value !== undefined);
  return (
    <Link
      href={href}
      data-slot="record-row"
      className={cn(
        'bg-card border-outline shadow-row lift flex items-center gap-x-3.5 gap-y-2 rounded-[14px] border-2 px-4 py-2 md:flex-nowrap',
        !isCompact && 'flex-wrap',
        className,
      )}
    >
      <AreaTile module={module} letter={letter} className="size-10 text-lg" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'text-body font-bold leading-[1.27]',
            isWrapping ? 'break-words' : 'truncate',
            // A compact row's title may take two lines on a phone rather than be cut off.
            isCompact && 'max-md:line-clamp-2 max-md:whitespace-normal max-md:break-words',
          )}
        >
          {title}
        </span>
        {secondLine === undefined ? null : (
          <span
            className={cn(
              'text-secondary text-muted-foreground',
              isWrapping
                ? 'break-words'
                : isCompact
                  ? 'truncate'
                  : 'max-md:line-clamp-2 max-md:break-words md:truncate',
            )}
          >
            {secondLine}
          </span>
        )}
      </span>
      {hasExtras ? (
        <span
          className={cn(
            'flex items-center gap-x-3.5 gap-y-1.5 md:flex-nowrap',
            isCompact ? 'shrink-0' : 'basis-full flex-wrap ps-[54px] md:basis-auto md:ps-0',
          )}
        >
          {amount === undefined ? null : <span className="text-label">{amount}</span>}
          {reminder === undefined ? null : (
            <span className="text-secondary text-muted-foreground flex items-center gap-1">
              <Bell aria-hidden="true" focusable="false" size={13} className="shrink-0" />
              {reminder}
            </span>
          )}
          {when === undefined ? null : (
            <span
              className={cn('text-secondary text-muted-foreground', isCompact && 'max-md:sr-only')}
            >
              {when}
              {exactDate === undefined ? null : <span className="sr-only"> ({exactDate})</span>}
            </span>
          )}
          {status}
        </span>
      ) : null}
    </Link>
  );
}
