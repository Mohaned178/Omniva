'use client';

import { Bell, Clock } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DateTile } from '@/components/ui/date-tile';
import { FileTile } from '@/components/ui/file-tile';
import { RecordRow } from '@/components/ui/record-row';
import { SectionCard } from '@/components/ui/section-card';
import { StatusPill } from '@/components/ui/status-pill';
import { KitDemo, KitSection } from './kit-parts';

export function ListsSection() {
  const t = useTranslations('designKit.lists');
  const words = {
    scanning: t('fileScanningWords'),
    scannedSafe: t('fileSafeWords'),
    rejected: t('fileRejectedWords'),
  };
  return (
    <KitSection name="lists">
      <KitDemo title={t('recordRow')} className="grid">
        <RecordRow
          href="#kit-lists"
          module="documents"
          letter={t('rowTitle')}
          title={t('rowTitle')}
          secondLine={t('rowSecond')}
          when={t('rowWhen')}
          reminder={t('rowReminder')}
          status={
            <StatusPill tone="warning" icon={Clock}>
              {t('rowStatus')}
            </StatusPill>
          }
        />
        <RecordRow
          href="#kit-lists"
          module="finance"
          letter={t('rowTitle')}
          title={t('rowTitle')}
          secondLine={t('rowSecond')}
          amount={t('rowAmount')}
          when={t('rowWhen')}
        />
        <RecordRow
          href="#kit-lists"
          module="assets"
          letter={t('rowPlain')}
          title={t('rowPlain')}
          secondLine={t('rowPlainSecond')}
        />
      </KitDemo>
      <KitDemo title={t('dateTile')} className="gap-4">
        <DateTile module="documents" date={{ year: 2026, month: 12, day: 14 }} />
        <DateTile module="subscriptions" date={{ year: 2026, month: 12, day: 9 }} />
        <DateTile module="finance" date={{ year: 2026, month: 12, day: 18 }} />
        <DateTile module="travel" date={{ year: 2027, month: 3 }} />
      </KitDemo>
      <KitDemo title={t('sectionCard')} className="grid max-w-[712px]">
        <SectionCard
          title={t('cardTitle')}
          icon={Bell}
          action={
            <a
              href="#kit-lists"
              className="text-primary-text font-bold underline underline-offset-2"
            >
              {t('cardAction')}
            </a>
          }
        >
          <p className="text-muted-foreground">{t('cardBody')}</p>
        </SectionCard>
      </KitDemo>
      <KitDemo title={t('fileTile')} className="grid max-w-[712px]">
        <FileTile
          name={t('fileSafe')}
          sizeText={t('fileSize')}
          status="available"
          words={words}
          actions={<Button variant="outline">{t('fileRemove')}</Button>}
        />
        <FileTile
          name={t('fileScanning')}
          sizeText={t('fileSize')}
          status="scanning"
          words={words}
        />
        <FileTile
          name={t('fileRejected')}
          sizeText={t('fileSize')}
          status="infected"
          words={words}
        />
      </KitDemo>
    </KitSection>
  );
}
