'use client';

import { TriangleAlert, Upload } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';

const CARD_CLASS =
  'border-outline shadow-card flex flex-col gap-3 rounded-[22px] border-2 p-5 md:p-6';

/** What the checked file would do, and the one button that does it (Figma "Card: Ready"). */
export function ImportReady({
  readyCount,
  rowCount,
  isImporting,
  error,
  onImport,
}: {
  readonly readyCount: number;
  readonly rowCount: number;
  readonly isImporting: boolean;
  /** The message for why the import was refused, already translated. */
  readonly error: string | undefined;
  readonly onImport: () => void;
}) {
  const t = useTranslations('spreadsheetImport');
  const eyebrowId = useId();
  return (
    <section aria-labelledby={eyebrowId} className={`bg-primary-tint ${CARD_CLASS}`}>
      <p
        id={eyebrowId}
        className="text-primary-deep text-eyebrow font-extrabold tracking-[0.1em] uppercase"
      >
        {readyCount > 0 ? t('ready.eyebrow') : t('ready.eyebrowNone')}
      </p>
      <div className="flex items-start gap-2.5">
        <Upload
          aria-hidden="true"
          focusable="false"
          size={22}
          strokeWidth={1.8}
          className="mt-0.5 shrink-0"
        />
        <p role="status" className="font-display text-card-title min-w-0">
          {t('summary', { ready: readyCount, total: rowCount })}
        </p>
      </div>
      {error === undefined ? null : <FormAlert>{error}</FormAlert>}
      <Button className="w-full" onClick={onImport} disabled={readyCount === 0 || isImporting}>
        {isImporting ? t('importing') : t('import', { count: readyCount })}
      </Button>
      <p className="text-secondary text-muted-foreground">{t('ready.undoHint')}</p>
    </section>
  );
}

/** Shown in the ready card's place until a column holds each record's name, which every record needs. */
export function ImportNeedsName() {
  const t = useTranslations('spreadsheetImport');
  return (
    <section className={`bg-area-assets-tint ${CARD_CLASS}`}>
      <div className="flex items-start gap-2.5">
        <TriangleAlert
          aria-hidden="true"
          focusable="false"
          size={22}
          strokeWidth={1.8}
          className="mt-0.5 shrink-0"
        />
        <p role="alert" className="font-display text-card-title min-w-0">
          {t('needsName')}
        </p>
      </div>
    </section>
  );
}
