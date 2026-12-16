'use client';

import type { CalendarFeedTitles } from '@omniva/schemas';
import { CalendarDays, Eye } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { LinkButton } from '@/components/ui/link-button';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwitchRow } from './switch-row';
import {
  useCalendarFeed,
  useReplaceCalendarFeedLink,
  useUpdateCalendarFeed,
} from './your-data-queries';

/** The id Settings' menu, and the Calendar page, jump to. */
export const CALENDAR_FEED_ID = 'calendar-feed';

const TITLES: readonly CalendarFeedTitles[] = ['minimal', 'full'];

/**
 * Showing the user's dates in their own calendar app through a secret link (spec L138). It is
 * off until the user turns it on, and says plainly what then leaves Omniva before they can.
 */
export function CalendarFeedCard() {
  const t = useTranslations('settings.calendarFeed');
  const feed = useCalendarFeed();
  const update = useUpdateCalendarFeed();

  return (
    <SectionCard
      id={CALENDAR_FEED_ID}
      icon={CalendarDays}
      title={t('heading')}
      description={t('intro')}
      className="scroll-mt-6"
    >
      {feed.data === undefined ? (
        <QueryStatus isError={feed.isError} />
      ) : (
        <>
          <NoticeStrip icon={Eye}>{feed.data.notice}</NoticeStrip>
          <SwitchRow
            label={t('switch')}
            hint={feed.data.isOn ? t('switchOn') : t('switchOff')}
            checked={feed.data.isOn}
            disabled={update.isPending}
            onCheckedChange={(isOn) => {
              update.mutate({ isOn, titles: feed.data.titles });
            }}
          />
          <SegmentedControl
            label={t('titles.label')}
            value={feed.data.titles}
            disabled={update.isPending}
            onValueChange={(titles) => {
              update.mutate({ isOn: feed.data.isOn, titles: titles as CalendarFeedTitles });
            }}
            options={TITLES.map((titles) => ({ value: titles, label: t(`titles.${titles}`) }))}
          />
          <p className="text-secondary text-muted-foreground">
            {t(`titles.${feed.data.titles}Hint`)}
          </p>
          {update.isError ? <FormAlert>{t('changeFailed')}</FormAlert> : null}
          {feed.data.url === null ? null : <FeedLink url={feed.data.url} />}
        </>
      )}
    </SectionCard>
  );
}

function FeedLink({ url }: { readonly url: string }) {
  const t = useTranslations('settings.calendarFeed');
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-label">{t('linkLabel')}</p>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <p
          data-testid="calendar-feed-link"
          className="bg-paper-raised border-border text-label min-h-11 min-w-0 flex-1 rounded-md border-2 px-3.5 py-2.5 break-all select-all"
        >
          {url}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            setCopy('idle');
            void copyLink();
          }}
        >
          {t('copy')}
        </Button>
      </div>
      <p role="status" className="text-secondary text-muted-foreground empty:hidden">
        {copy === 'copied' ? t('copied') : copy === 'failed' ? t('copyFailed') : ''}
      </p>
      <ReplaceLink
        onReplaced={() => {
          setCopy('idle');
        }}
      />
    </div>
  );
}

/** Asks first: the old link stops working at once, in every calendar app that holds it. */
function ReplaceLink({ onReplaced }: { readonly onReplaced: () => void }) {
  const t = useTranslations('settings.calendarFeed');
  const replace = useReplaceCalendarFeedLink();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div>
        <LinkButton
          onClick={() => {
            replace.reset();
            setIsOpen(true);
          }}
        >
          {t('replace')}
        </LinkButton>
      </div>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('replaceTitle')}</DialogTitle>
            <DialogDescription>{t('replaceBody')}</DialogDescription>
          </DialogHeader>
          {replace.isError ? <FormAlert>{t('replaceFailed')}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('replaceKeep')}</Button>
            </DialogClose>
            <Button
              disabled={replace.isPending}
              onClick={() => {
                replace.mutate(undefined, {
                  onSuccess: () => {
                    onReplaced();
                    setIsOpen(false);
                  },
                });
              }}
            >
              {t('replaceConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
