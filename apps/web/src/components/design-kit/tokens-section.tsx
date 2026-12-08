'use client';

import { useTranslations } from 'next-intl';
import { KitDemo, KitSection } from './kit-parts';

/** CSS variable names are identifiers, not words, so they live here and not in the messages. */
const PAPER = [
  '--background',
  '--paper-raised',
  '--card',
  '--muted',
  '--border',
  '--foreground',
  '--muted-foreground',
  '--faint-foreground',
  '--outline',
] as const;
const TEAL = [
  '--primary',
  '--primary-foreground',
  '--primary-text',
  '--primary-deep',
  '--primary-tint',
] as const;
const STATUS = [
  '--success',
  '--success-tint',
  '--warning',
  '--warning-tint',
  '--destructive',
  '--destructive-tint',
  '--destructive-ink',
] as const;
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
const SURFACES = [
  '--divider-soft',
  '--weekend',
  '--weekend-faint',
  '--selected-day',
  '--row-hover',
] as const;
const TYPE_SCALE = [
  ['text-hero', '--text-hero'],
  ['text-page-title', '--text-page-title'],
  ['text-card-title', '--text-card-title'],
  ['text-body', '--text-body'],
  ['text-label', '--text-label'],
  ['text-secondary', '--text-secondary'],
  ['text-eyebrow', '--text-eyebrow'],
] as const;

function Swatch({ variable }: { readonly variable: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="border-outline size-10 shrink-0 rounded-md border-2"
        style={{ background: `var(${variable})` }}
      />
      <code className="text-secondary">{variable}</code>
    </div>
  );
}

export function TokensSection() {
  const t = useTranslations('designKit.tokens');
  return (
    <KitSection name="tokens">
      <KitDemo title={t('paper')} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PAPER.map((variable) => (
          <Swatch key={variable} variable={variable} />
        ))}
      </KitDemo>
      <KitDemo title={t('teal')} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TEAL.map((variable) => (
          <Swatch key={variable} variable={variable} />
        ))}
      </KitDemo>
      <KitDemo title={t('status')} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STATUS.map((variable) => (
          <Swatch key={variable} variable={variable} />
        ))}
      </KitDemo>
      <KitDemo title={t('areas')} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {AREAS.flatMap((area) => [
          <Swatch key={area} variable={`--area-${area}`} />,
          <Swatch key={`${area}-tint`} variable={`--area-${area}-tint`} />,
          <Swatch key={`${area}-deep`} variable={`--area-${area}-deep`} />,
        ])}
      </KitDemo>
      <KitDemo
        title={t('surfaces')}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {SURFACES.map((variable) => (
          <Swatch key={variable} variable={variable} />
        ))}
      </KitDemo>
      <KitDemo title={t('type')} className="grid gap-4">
        {TYPE_SCALE.map(([utility, variable]) => (
          <div key={utility} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <code className="text-secondary w-44 shrink-0">{variable}</code>
            <span
              className={`${utility} ${utility === 'text-hero' || utility === 'text-page-title' || utility === 'text-card-title' ? 'font-display' : ''}`}
            >
              {t('typeSample')}
            </span>
          </div>
        ))}
      </KitDemo>
      <KitDemo title={t('shadows')} className="gap-8">
        <div className="bg-card border-outline shadow-card rounded-[22px] border-2 p-6">
          {t('shadowCard')}
        </div>
        <div className="bg-card border-outline shadow-row rounded-[14px] border-2 px-4 py-3">
          {t('shadowRow')}
        </div>
      </KitDemo>
      <KitDemo title={t('radii')}>
        <div className="bg-card border-outline rounded-[22px] border-2 px-6 py-5">
          {t('radiusCard')}
        </div>
        <div className="bg-card border-outline rounded-[14px] border-2 px-6 py-5">
          {t('radiusRow')}
        </div>
        <div className="bg-card border-outline rounded-md border-2 px-6 py-5">
          {t('radiusControl')}
        </div>
        <div className="bg-card border-outline rounded-full border-2 px-6 py-5">
          {t('radiusPill')}
        </div>
      </KitDemo>
    </KitSection>
  );
}
