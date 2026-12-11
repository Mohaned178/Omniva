'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { useSecurityLog } from './security-queries';

/** The Security log: what happened to the user's sign-in, seen by them alone. */
export function SecurityLogPanel() {
  const t = useTranslations('security.log');
  const format = useFormatter();
  const headingId = useId();
  const log = useSecurityLog();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-body font-extrabold">
        {t('heading')}
      </h3>
      {log.data === undefined ? (
        <QueryStatus isError={log.isError} />
      ) : (
        <ol aria-labelledby={headingId} className="space-y-2">
          {log.data.map((entry) => (
            <li key={entry.id} className="text-secondary">
              <span className="font-medium">{t(`events.${entry.kind}`)}</span>
              {entry.device === null ? null : ` · ${entry.device}`}
              {' · '}
              <time dateTime={entry.occurredAt} className="text-muted-foreground">
                {format.dateTime(new Date(entry.occurredAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
