'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from './button';
import { buttonClassName } from './button-styles';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import { LinkButton } from './link-button';
import { cn } from '@/lib/utils';

/**
 * Who made a change: the user, another member of the workspace, or Omniva on its own (which is
 * always automatic and undoable).
 */
export type HistoryActor = 'you' | 'member' | 'omniva';

export interface HistoryEntry {
  readonly id: string;
  readonly actor: HistoryActor;
  /** What was done, before what it was done to: "Renewal moved on for". */
  readonly action: string;
  /** What it was done to, named in bold: "Spotify". */
  readonly subject?: string;
  /** Where the subject leads, when it is a record that can be opened. */
  readonly subjectHref?: string;
  /** A second fact about the change: "to 4 January". */
  readonly detail?: string;
  /** When, already worded for where it shows: "09:12", "Yesterday". */
  readonly time: string;
  /**
   * Reverses the change. Give it only on an entry that can be undone (a change Omniva made on its
   * own that nothing has changed since); an entry without it shows no Undo.
   */
  readonly onUndo?: () => void;
  /**
   * Makes Undo ask first, in a dialog, before `onUndo` runs: for an undo that takes many records
   * away. Words the question and the button that answers it.
   */
  readonly confirmUndo?: {
    readonly title: string;
    readonly description: string;
    readonly confirm: string;
  };
  /** The change has been undone: the row says so and offers no Undo. */
  readonly isUndone?: boolean;
}

/**
 * How the list looks. `page` is the Activity page's: an actor circle ("Y" or "O"), the change in
 * words, and an Undo button. `compact` is the Overview's "What changed": a small dot and an Undo
 * link. `lines` is the record's History: plain lines with a bullet. In every look the words
 * "by you" or "by Omniva" carry who acted, so neither the colour nor the circle is the only signal.
 */
export type HistoryLook = 'page' | 'compact' | 'lines';

/** Who acted, in words. An Omniva change says it was automatic where `automatic` is set. */
function useByWords(actor: HistoryActor, { automatic }: { readonly automatic: boolean }): string {
  const t = useTranslations('historyTimeline');
  if (actor === 'you') return t('byYou');
  if (actor === 'member') return t('byMember');
  return automatic ? t('byOmnivaAutomatic') : t('byOmniva');
}

/** The change as one phrase, for Undo's name: "Renewal moved on for Spotify". */
function changeOf({ action, subject }: HistoryEntry): string {
  return subject === undefined ? action : `${action} ${subject}`;
}

/** Undo, as an outlined button on a full row and as a teal link on the compact ones. */
function UndoAction({
  entry,
  look,
  className,
}: {
  readonly entry: HistoryEntry;
  readonly look: 'button' | 'link';
  readonly className?: string;
}) {
  const t = useTranslations('historyTimeline');
  const { onUndo, confirmUndo } = entry;
  if (entry.isUndone === true) {
    return <span className="text-muted-foreground text-secondary shrink-0">{t('undone')}</span>;
  }
  if (onUndo === undefined) return null;
  const label = t('undoLabel', { change: changeOf(entry) });
  if (confirmUndo !== undefined) {
    return (
      <Dialog>
        <DialogTrigger asChild>
          {look === 'link' ? (
            <LinkButton aria-label={label} className={className}>
              {t('undo')}
            </LinkButton>
          ) : (
            <button
              type="button"
              aria-label={label}
              className={buttonClassName('outline', 'shrink-0')}
            >
              {t('undo')}
            </button>
          )}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmUndo.title}</DialogTitle>
            <DialogDescription>{confirmUndo.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('undoKeep')}</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={onUndo}>{confirmUndo.confirm}</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return look === 'link' ? (
    <LinkButton onClick={onUndo} aria-label={label} className={className}>
      {t('undo')}
    </LinkButton>
  ) : (
    <button
      type="button"
      onClick={onUndo}
      aria-label={label}
      className={buttonClassName('outline', 'shrink-0')}
    >
      {t('undo')}
    </button>
  );
}

function Title({
  entry,
  bold,
}: {
  readonly entry: HistoryEntry;
  readonly bold: boolean;
}): ReactNode {
  return (
    <>
      {entry.action}
      {entry.subject === undefined ? null : (
        <>
          {' '}
          {entry.subjectHref === undefined ? (
            <span className={bold ? 'font-bold' : undefined}>{entry.subject}</span>
          ) : (
            <Link href={entry.subjectHref} className={cn('underline', bold && 'font-bold')}>
              {entry.subject}
            </Link>
          )}
        </>
      )}
    </>
  );
}

function PageRow({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations('historyTimeline');
  const by = useByWords(entry.actor, { automatic: false });
  const mine = entry.actor !== 'omniva';
  const second =
    entry.detail === undefined
      ? t('pageLineNoDetail', { by, time: entry.time })
      : t('pageLine', { detail: entry.detail, by, time: entry.time });
  return (
    <div className="flex items-center gap-3.5 py-2.5">
      <span
        aria-hidden="true"
        data-actor={entry.actor}
        style={mine ? { color: 'var(--area-assets-deep)' } : undefined}
        className={cn(
          'border-outline text-label shadow-card flex size-8 shrink-0 items-center justify-center rounded-full border-2',
          mine ? 'bg-card' : 'bg-primary text-primary-foreground',
        )}
      >
        {t(`initial.${entry.actor}`)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body">
          <Title entry={entry} bold />
        </p>
        <p className="text-secondary text-muted-foreground">{second}</p>
      </div>
      <UndoAction entry={entry} look="button" />
    </div>
  );
}

function CompactRow({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations('historyTimeline');
  const by = useByWords(entry.actor, { automatic: true });
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <span
        aria-hidden="true"
        data-actor={entry.actor}
        className={cn(
          'border-outline mt-[7px] size-2.5 shrink-0 rounded-full border-[1.5px]',
          entry.actor === 'omniva' ? 'bg-primary' : 'bg-area-assets',
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body">
          {entry.detail === undefined ? (
            <Title entry={entry} bold={false} />
          ) : (
            t.rich('titleWithDetail', {
              title: () => <Title entry={entry} bold={false} />,
              detail: entry.detail,
            })
          )}
        </p>
        <p className="text-secondary text-muted-foreground">
          {t('compactLine', { time: entry.time, by })}
        </p>
      </div>
      <UndoAction entry={entry} look="link" className="shrink-0 px-1" />
    </div>
  );
}

function LineRow({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations('historyTimeline');
  const by = useByWords(entry.actor, { automatic: false });
  return (
    <p className="text-secondary text-muted-foreground flex flex-wrap items-center gap-x-1">
      <span aria-hidden="true">•</span>
      <span>
        <Title entry={entry} bold={false} /> {t('lineWho', { by, time: entry.time })}
        {entry.detail === undefined ? null : <> {t('lineDetail', { detail: entry.detail })}</>}
      </span>
      <UndoAction entry={entry} look="link" className="ms-2 px-1" />
    </p>
  );
}

const ROW_OF_LOOK: Readonly<
  Record<HistoryLook, (props: { readonly entry: HistoryEntry }) => ReactNode>
> = {
  page: PageRow,
  compact: CompactRow,
  lines: LineRow,
};

/** What happened, newest first, with who did it, when, and Undo where there is one. */
export function HistoryTimeline({
  entries,
  look = 'page',
  label,
  className,
}: {
  readonly entries: readonly HistoryEntry[];
  readonly look?: HistoryLook;
  /** Names the list for a screen reader ("History"). */
  readonly label?: string;
  readonly className?: string;
}) {
  const Row = ROW_OF_LOOK[look];
  return (
    <ol
      data-slot="history-timeline"
      aria-label={label}
      className={cn(look === 'lines' ? 'grid gap-2' : 'grid', className)}
    >
      {entries.map((entry) => (
        <li key={entry.id}>
          <Row entry={entry} />
        </li>
      ))}
    </ol>
  );
}
