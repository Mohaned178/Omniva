import { useTranslations } from 'next-intl';

/** The one-line legend under the grid (Figma "Legend"): what the two shapes mean. */
export function CalendarKey() {
  const t = useTranslations('calendar.key');
  return (
    <p
      data-slot="calendar-key"
      className="text-secondary text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 ps-2"
    >
      <span>
        <span aria-hidden="true">●&nbsp; </span>
        {t('event')}
      </span>
      <span>
        <span aria-hidden="true">◆&nbsp; </span>
        {t('keyDate')}
      </span>
      <span>{t('colours')}</span>
    </p>
  );
}
