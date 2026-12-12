'use client';

import { useTranslations } from 'next-intl';
import {
  AreaArt,
  LostPageArt,
  Mascot,
  OmnivaMark,
  TYPE_ART,
  TypeArt,
  type BuiltInTypeKey,
} from '@/components/art';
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
  const typeNames = useTranslations('types');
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
      <KitDemo
        title={t('typeArt')}
        note={t('typeArtNote')}
        className="grid grid-cols-2 gap-6 sm:grid-cols-4 md:grid-cols-6"
      >
        {/* TYPE_ART holds exactly the built-in keys, which Object.keys cannot say. */}
        {(Object.keys(TYPE_ART) as BuiltInTypeKey[]).map((typeKey) => (
          <figure
            key={typeKey}
            className="grid justify-items-center gap-2"
            data-slot="kit-type-art"
          >
            <span className="border-outline bg-paper-raised shadow-row rounded-[18px] border-2 p-1.5">
              <TypeArt typeKey={typeKey} homeModule="general" size={72} />
            </span>
            <figcaption className="text-secondary text-center">
              {typeNames(`${typeKey}.name`)}
            </figcaption>
          </figure>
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
