'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { Switch } from '@/components/ui/switch';
import { ActionsSection } from './actions-section';
import { FieldsSection } from './fields-section';
import { IconsSection } from './icons-section';
import { KIT_SECTIONS } from './kit-parts';
import { ListsSection } from './lists-section';
import { MarksSection } from './marks-section';
import { ArtSection, StatesSection } from './states-section';
import { TimeSection } from './time-section';
import { TokensSection } from './tokens-section';
import { useDirection } from './use-direction';

/**
 * The design kit: every shared piece with invented data, grouped into sections, with a switch
 * that turns the whole page right-to-left to check that layouts mirror (plan section 3, group H).
 * The page that mounts it answers 404 in a production build.
 */
export function DesignKit() {
  const t = useTranslations('designKit');
  const [rtl, setRtl] = useDirection();

  // The demo page headers each take focus on mount, which scrolls to the last. Put the reader
  // back at the top, on the kit's own title. A parent's effect runs after its children's.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="mx-auto grid w-full max-w-[1096px] gap-14 px-6 py-12 xl:px-0">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        accent={t('accent')}
        description={t('intro')}
        actions={
          <div className="flex items-center gap-3">
            <Switch id="kit-rtl" checked={rtl} onCheckedChange={setRtl} />
            <Label htmlFor="kit-rtl">{t('rtl.label')}</Label>
          </div>
        }
      />
      <nav aria-label={t('sectionsNav')}>
        <ul className="flex flex-wrap gap-2">
          {KIT_SECTIONS.map((name) => (
            <li key={name}>
              <a
                href={`#kit-${name}`}
                className="border-outline bg-card text-label hover:bg-muted inline-flex min-h-11 items-center rounded-full border-2 px-4"
              >
                {t(`section.${name}.title`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <TokensSection />
      <IconsSection />
      <MarksSection />
      <ListsSection />
      <ActionsSection />
      <FieldsSection />
      <StatesSection />
      <ArtSection />
      <TimeSection />
    </main>
  );
}
