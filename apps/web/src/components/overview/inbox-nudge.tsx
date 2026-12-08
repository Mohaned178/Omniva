'use client';

import { shouldNudgeAboutInbox } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useInbox } from '@/components/capture/capture-queries';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { INBOX_PATH } from '@/lib/routes';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * The Inbox nudge (GLOSSARY.md, story 146): one quiet strip, only once a capture has waited
 * three days or more. Until the Inbox and the workspace's time zone have answered, and when
 * either fails, it shows nothing: a nudge that cannot be sure stays out of the way, and the
 * Inbox is one tap from the navigation anyway.
 */
export function InboxNudge() {
  const t = useTranslations('overview.inboxNudge');
  const inbox = useInbox();
  const { isReady, now, timeZone } = useWorkspaceToday();
  const waiting = inbox.data;
  if (waiting === undefined || !isReady || !shouldNudgeAboutInbox(waiting, now, timeZone)) {
    return null;
  }
  const count = waiting.length;
  return (
    <NoticeStrip
      count={count}
      action={
        <Link
          href={INBOX_PATH}
          aria-label={t('sortLabel', { count })}
          className="underline underline-offset-2"
        >
          {t('sort', { count })}
        </Link>
      }
    >
      {t('text', { count })}
    </NoticeStrip>
  );
}
