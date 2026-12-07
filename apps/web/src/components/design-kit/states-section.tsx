'use client';

import { useTranslations } from 'next-intl';
import { AreaArt, LostPageArt, Mascot, OmnivaMark } from '@/components/art';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { KitDemo, KitSection } from './kit-parts';

const AREAS = [
  'documents',
  'assets',
  'subscriptions',
  'finance',
  'home',
  'productivity',
  'travel',
  'social',
] as const;

export function StatesSection() {
  const t = useTranslations('designKit.states');
  return (
    <KitSection name="states">
      <KitDemo title={t('empty')} className="grid">
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={<Button>{t('emptyAction')}</Button>}
        />
      </KitDemo>
      <KitDemo title={t('loading')} className="grid max-w-xl gap-8">
        <LoadingState shape="lines" />
        <LoadingState shape="rows" />
        <LoadingState shape="card" />
      </KitDemo>
      <KitDemo title={t('error')} className="grid max-w-xl">
        <ErrorState message={t('errorMessage')} onRetry={() => undefined} />
      </KitDemo>
    </KitSection>
  );
}

export function ArtSection() {
  const t = useTranslations('designKit.art');
  return (
    <KitSection name="art">
      <KitDemo title={t('mascot')}>
        <Mascot />
      </KitDemo>
      <KitDemo title={t('areaArt')}>
        {AREAS.map((module) => (
          <AreaArt key={module} module={module} />
        ))}
      </KitDemo>
      <KitDemo title={t('mark')}>
        <OmnivaMark />
      </KitDemo>
      <KitDemo title={t('lost')}>
        <LostPageArt />
      </KitDemo>
    </KitSection>
  );
}
