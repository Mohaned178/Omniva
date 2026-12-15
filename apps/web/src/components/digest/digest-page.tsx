'use client';

import { weekSnoozeEnd } from '@omniva/domain-rules';
import type { Digest, DigestKeyDateEntry } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { UpcomingWords } from '@/components/key-dates/upcoming-words';
import { datedKeyDateOf, useReminderAction } from '@/components/key-dates/key-date-queries';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { QueryStatus } from '@/components/ui/query-status';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { INBOX_PATH, recordPath, SETTINGS_PATH } from '@/lib/routes';
import { useLatestDigest } from './digest-queries';

/** The latest digest, each entry something to open, mark done or snooze (spec E60, E61). */
export function DigestPage() {
  const t = useTranslations('digest');
  const latest = useLatestDigest();

  return (
    <div className="space-y-8">
      <FocusedHeading>{t('heading')}</FocusedHeading>
      {latest.data === undefined ? (
        <QueryStatus isError={latest.isError} />
      ) : latest.data.digest === null ? (
        <p className="text-muted-foreground">{t('none')}</p>
      ) : (
        <DigestContents digest={latest.data.digest} />
      )}
      <p>
        <Link href={SETTINGS_PATH} className="underline">
          {t('settingsLink')}
        </Link>
      </p>
    </div>
  );
}

function DigestContents({ digest }: { readonly digest: Digest }) {
  const t = useTranslations('digest');
  if (digest.isQuietWeek) return <p>{t('quiet')}</p>;
  const leftOut = digest.leftOut.comingUp + digest.leftOut.decisions;

  return (
    <div className="space-y-8">
      <p className="text-muted-foreground text-sm">{t('sentFor', { date: digest.dueOn })}</p>
      <KeyDateSection heading={t('comingUp')} entries={digest.comingUp} />
      <KeyDateSection heading={t('decisions')} entries={digest.decisions} />
      {leftOut > 0 ? <p>{t('leftOut', { count: leftOut })}</p> : null}
      {digest.inboxCaptures > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t('inbox')}</h2>
          <p>
            {t('inboxCaptures', { count: digest.inboxCaptures })}{' '}
            <Link href={INBOX_PATH} className="underline">
              {t('openInbox')}
            </Link>
          </p>
        </section>
      ) : null}
      {digest.connectionSuggestions.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">{t('connections')}</h2>
          <ul className="space-y-1">
            {digest.connectionSuggestions.map(({ recordId, recordTitle }) => (
              <li key={recordId}>
                {t('connectionSuggestion', { title: recordTitle })}{' '}
                <Link href={recordPath(recordId)} className="underline">
                  {t('open')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {digest.insight === null ? null : <p className="font-medium">{digest.insight}</p>}
    </div>
  );
}

function KeyDateSection({
  heading,
  entries,
}: {
  readonly heading: string;
  readonly entries: readonly DigestKeyDateEntry[];
}) {
  const headingId = useId();
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-xl font-semibold">
        {heading}
      </h2>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <KeyDateEntry key={`${entry.recordId}-${entry.fieldKey}`} entry={entry} />
        ))}
      </ul>
    </section>
  );
}

/** One entry with what the user can do about it: open it, mark it done, or snooze it. */
function KeyDateEntry({ entry }: { readonly entry: DigestKeyDateEntry }) {
  const t = useTranslations('digest');
  const action = useReminderAction(entry);
  const { today } = useWorkspaceToday();
  const textId = useId();
  // A snooze stops at the date, so a date that is here or has passed can only be marked done.
  const choices =
    weekSnoozeEnd(datedKeyDateOf(entry), today) === undefined
      ? (['handled'] as const)
      : (['handled', 'snoozed'] as const);

  return (
    <li className="space-y-1">
      <p id={textId}>
        <Link href={recordPath(entry.recordId)} className="underline">
          {entry.recordTitle}
        </Link>
        {', '}
        <UpcomingWords daysUntil={entry.daysUntil} precision={entry.precision} />
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <Button
            key={choice}
            variant="outline"
            aria-describedby={textId}
            disabled={action.isPending}
            onClick={() => {
              action.mutate(choice);
            }}
            className="px-3 py-1 text-sm"
          >
            {choice === 'handled' ? t('done') : t('snooze')}
          </Button>
        ))}
      </div>
      {action.isSuccess ? <p role="status">{t('actionDone')}</p> : null}
      {action.isError ? <FormAlert>{t('actionFailed')}</FormAlert> : null}
    </li>
  );
}
