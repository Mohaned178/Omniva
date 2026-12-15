'use client';

import { useTranslations } from 'next-intl';
import { CircleHelp, Check, Hourglass, TriangleAlert } from '@/components/icons';
import { StatusPill, type PillTone } from '@/components/ui/status-pill';
import { deviceTimeZone } from '@/components/settings/time-zones';
import { useDayWording } from '@/components/ui/use-day-wording';
import { LogoMark } from '@/components/art/logo-mark';
import { SectionCard } from '@/components/ui/section-card';
import { type HealthReport, useHealthReport } from './use-health-report';

type DisplayedStatus = HealthReport['components']['api'] | 'unknown' | 'checking';
type ComponentName = 'web' | keyof HealthReport['components'];
type OverallMessage = HealthReport['status'] | 'unreachable' | 'checking';

const COMPONENT_ORDER: readonly ComponentName[] = ['web', 'api', 'database', 'redis', 'worker'];

const PILL_FOR_STATUS: Readonly<Record<DisplayedStatus, { tone: PillTone; icon: typeof Check }>> = {
  up: { tone: 'success', icon: Check },
  down: { tone: 'destructive', icon: TriangleAlert },
  unknown: { tone: 'warning', icon: CircleHelp },
  checking: { tone: 'quiet', icon: Hourglass },
};

export function HealthPanel() {
  const t = useTranslations('health');
  const app = useTranslations('app');
  const dates = useDayWording();
  const { data: report, isError, isPending } = useHealthReport();

  const statusOf = (name: ComponentName): DisplayedStatus => {
    // This page rendering at all is the proof that the web app is up.
    if (name === 'web') return 'up';
    if (report) return report.components[name];
    if (isPending) return 'checking';
    return name === 'api' ? 'down' : 'unknown';
  };
  const overall: OverallMessage = report?.status ?? (isError ? 'unreachable' : 'checking');

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p
          data-testid="health-logo"
          className="font-display text-card-title flex items-center gap-2.5"
        >
          <LogoMark />
          {app('name')}
        </p>
        <h1 className="font-display text-page-title">{t('title')}</h1>
        <p className="text-body text-muted-foreground">{t('description')}</p>
      </div>
      <SectionCard title={t('componentsLabel')} className="gap-4">
        <p role="status" aria-live="polite" className="font-medium">
          {t(`overall.${overall}`)}
        </p>
        <ul
          aria-label={t('componentsLabel')}
          className="divide-outline/20 border-outline/20 divide-y rounded-md border"
        >
          {COMPONENT_ORDER.map((name) => {
            const status = statusOf(name);
            return (
              <li key={name} className="flex items-center justify-between gap-4 px-4 py-3">
                <span>{t(`components.${name}`)}</span>
                <StatusPill {...PILL_FOR_STATUS[status]}>{t(`status.${status}`)}</StatusPill>
              </li>
            );
          })}
        </ul>
        {report && (
          <p className="text-muted-foreground text-sm">
            {t('checkedAt', {
              // The page is public, so no workspace: the time is read in the device's own zone.
              time: dates.time(report.checkedAt, deviceTimeZone()),
            })}
          </p>
        )}
      </SectionCard>
    </div>
  );
}
