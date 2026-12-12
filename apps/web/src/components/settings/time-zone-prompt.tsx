'use client';

import { Globe } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { SETTINGS_PATH } from '@/lib/routes';
import { useSaveWorkspaceSettings, useWorkspaceSettings } from './settings-queries';
import { deviceTimeZone } from './time-zones';

/**
 * Until the user chooses a time zone, reminders count days in UTC (spec D41). This offers the
 * device's own in one step, and leaves the choice to the user: nothing is set unasked.
 */
export function TimeZonePrompt() {
  const t = useTranslations('settings.timeZonePrompt');
  const headingId = useId();
  const settings = useWorkspaceSettings();
  const save = useSaveWorkspaceSettings();

  if (settings.data === undefined || settings.data.timeZone !== null) return null;
  const { quietHours } = settings.data;
  const timeZone = deviceTimeZone();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        {t('label')}
      </h2>
      <NoticeStrip
        icon={Globe}
        action={
          <span className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => {
                save.mutate({ timeZone, quietHours });
              }}
              disabled={save.isPending}
              className="py-1.5"
            >
              {t('use', { timeZone })}
            </Button>
            <Link href={SETTINGS_PATH} className="underline underline-offset-4">
              {t('choose')}
            </Link>
          </span>
        }
      >
        {t('body')}
      </NoticeStrip>
    </section>
  );
}
