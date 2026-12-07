'use client';

import type { TimelineEntry } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useCurrentSession } from '@/components/app/use-current-session';
import { Button } from '@/components/ui/button';
import { QueryStatus } from '@/components/ui/query-status';
import { recordPath } from '@/lib/routes';
import { useActivityTimeline, useUndoAutomaticChange } from './activity-queries';

/** The Activity Timeline (spec K132–K135): what changed, by whom, with Omniva's changes undoable. */
export function ActivityPage() {
  const t = useTranslations('activity');
  const headingId = useId();
  const timeline = useActivityTimeline();

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h1 id={headingId} className="text-3xl font-semibold">
        {t('heading')}
      </h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      {timeline.data === undefined ? (
        <TimelineStatus isError={timeline.isError} />
      ) : timeline.data.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul aria-labelledby={headingId} className="space-y-2">
          {timeline.data.map((entry) => (
            <TimelineRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}

function TimelineStatus({ isError }: { readonly isError: boolean }) {
  const t = useTranslations('activity');
  return (
    <QueryStatus
      isError={isError}
      shape="rows"
      loadingLabel={t('loading')}
      errorMessage={t('unavailable')}
    />
  );
}

function TimelineRow({ entry }: { readonly entry: TimelineEntry }) {
  const t = useTranslations('activity');
  const format = useFormatter();
  const { data: session } = useCurrentSession();
  const undo = useUndoAutomaticChange();
  const { automaticChangeId } = entry;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        {t(`action.${entry.action}`)} <EntrySubject entry={entry} />{' '}
        {t(`by.${actorOf(entry.actorUserId, session?.user.id)}`)}
      </span>
      <span className="text-muted-foreground text-sm">
        {format.dateTime(new Date(entry.occurredAt), { dateStyle: 'medium', timeStyle: 'short' })}
      </span>
      {entry.isUndoable && automaticChangeId !== null ? (
        <Button
          variant="outline"
          aria-label={t('undoLabel', { title: entry.recordTitle ?? '' })}
          disabled={undo.isPending}
          onClick={() => {
            undo.mutate(automaticChangeId);
          }}
        >
          {t('undo')}
        </Button>
      ) : null}
      {undo.isError ? <span role="alert">{t('undoFailed')}</span> : null}
    </li>
  );
}

/** What the entry is of: a record to open, an import's size, or, for a Deletion, nothing. */
function EntrySubject({ entry }: { readonly entry: TimelineEntry }) {
  const t = useTranslations('activity');
  if (entry.recordId !== null) {
    return (
      <Link href={recordPath(entry.recordId)} className="underline">
        {entry.recordTitle}
      </Link>
    );
  }
  if (entry.importBatchId !== null) {
    return t('importedCount', { count: entry.importedCount ?? 0 });
  }
  // A deleted record leaves nothing to name or open (ADR 0004).
  return null;
}

function actorOf(actorUserId: string | null, currentUserId: string | undefined) {
  if (actorUserId === null) return 'omniva';
  return actorUserId === currentUserId ? 'you' : 'member';
}
