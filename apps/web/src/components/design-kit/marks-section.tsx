'use client';

import type { LifeModule } from '@omniva/schemas';
import {
  Calendar,
  Check,
  CircleAlert,
  Clock,
  History,
  Mail,
  TriangleAlert,
} from '@/components/icons';
import { useTranslations } from 'next-intl';
import { AreaMark, AreaTile } from '@/components/ui/area-mark';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { PageHeader } from '@/components/ui/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { KitDemo, KitSection } from './kit-parts';

const AREAS: readonly LifeModule[] = [
  'documents',
  'assets',
  'subscriptions',
  'finance',
  'home',
  'productivity',
  'travel',
  'social',
];

const LIFECYCLE = [
  ['owned', 'owned'],
  ['disposed', 'disposed'],
  ['active', 'active'],
  ['ending', 'ending'],
  ['ended', 'ended'],
  ['valid', 'valid'],
  ['expired', 'expired'],
  ['open', 'open'],
  ['done', 'done'],
  ['upcoming', 'upcoming'],
  ['in_progress', 'inProgress'],
  ['past', 'past'],
  ['archived', 'archived'],
] as const;

export function MarksSection() {
  const t = useTranslations('designKit.marks');
  return (
    <KitSection name="marks">
      <KitDemo title={t('statusPills')}>
        <StatusPill tone="warning" icon={Clock}>
          {t('soon')}
        </StatusPill>
        <StatusPill tone="quiet" icon={History}>
          {t('passed')}
        </StatusPill>
        <StatusPill tone="destructive" icon={TriangleAlert}>
          {t('overdue')}
        </StatusPill>
        <StatusPill tone="destructive" icon={CircleAlert}>
          {t('decide')}
        </StatusPill>
        <StatusPill tone="success" icon={Check}>
          {t('done')}
        </StatusPill>
        <StatusPill tone="quiet" icon={Calendar}>
          {t('later')}
        </StatusPill>
      </KitDemo>
      <KitDemo title={t('lifecyclePills')}>
        {LIFECYCLE.map(([state, word]) => (
          <LifecyclePill key={state} state={state}>
            {t(word)}
          </LifecyclePill>
        ))}
      </KitDemo>
      <KitDemo title={t('areaMarks')} className="gap-6">
        {AREAS.map((module) => (
          <div key={module} className="flex items-center gap-3">
            <AreaMark module={module} />
            <AreaTile module={module} letter={module.charAt(0).toUpperCase()} />
          </div>
        ))}
      </KitDemo>
      <KitDemo title={t('pageHeader')} className="grid">
        <div className="bg-card border-divider-soft rounded-[22px] border-2 p-6">
          <PageHeader
            breadcrumbs={[
              { label: t('breadcrumbHome'), href: '#kit-marks' },
              { label: t('breadcrumbArea'), href: '#kit-marks' },
              { label: t('breadcrumbHere') },
            ]}
            eyebrow={t('pageHeaderEyebrow')}
            title={t('pageHeaderTitle')}
            accent={t('pageHeaderAccent')}
            accentInk="var(--area-subscriptions-deep)"
            description={t('pageHeaderDescription')}
          />
        </div>
      </KitDemo>
      <KitDemo title={t('noticeStrip')} className="grid">
        <NoticeStrip
          icon={Mail}
          action={
            <a href="#kit-marks" className="underline underline-offset-2">
              {t('noticeAction')}
            </a>
          }
        >
          {t('notice')}
        </NoticeStrip>
      </KitDemo>
    </KitSection>
  );
}
