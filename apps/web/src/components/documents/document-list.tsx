'use client';

import { DOCUMENT_VIEWS, type DocumentView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { Chip, ChipGroup } from '@/components/ui/chip';

/** The "All" chip's value: no smart view. */
const ALL = 'all';

/**
 * The smart views that find documents by what they are: all of them, those expiring soon, those
 * added lately, those with no link. There is no folder tree (spec H1, story 89). One view is
 * pressed at a time.
 */
export function DocumentViews({
  view,
  onChange,
}: {
  readonly view: DocumentView | undefined;
  readonly onChange: (view: DocumentView | undefined) => void;
}) {
  const t = useTranslations('documents');
  const current = view ?? ALL;
  return (
    <ChipGroup
      label={t('views.label')}
      value={[current]}
      onValueChange={(pressed) => {
        // Pressing the pressed chip leaves none pressed: it stays pressed, as a choice of one does.
        const chosen = pressed.find((value) => value !== current);
        if (chosen === undefined) return;
        onChange(DOCUMENT_VIEWS.find((option) => option === chosen));
      }}
    >
      <Chip value={ALL}>{t('views.all')}</Chip>
      {DOCUMENT_VIEWS.map((option) => (
        <Chip key={option} value={option}>
          {t(`views.${option}`)}
        </Chip>
      ))}
    </ChipGroup>
  );
}
