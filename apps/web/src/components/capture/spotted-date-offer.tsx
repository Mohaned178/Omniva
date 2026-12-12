import { CalendarDays } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { useDayWording } from '@/components/ui/use-day-wording';

/**
 * The date Quick add spotted in the text, offered as the optional date hint (story 147). Nothing
 * is filled in until the user presses "Use this date". The status region is always on the page,
 * so a screen reader hears the offer when it appears.
 */
export function SpottedDateOffer({
  day,
  onUse,
  onTurnDown,
}: {
  /** The spotted day as `YYYY-MM-DD`; nothing is offered without one. */
  readonly day: string | undefined;
  readonly onUse: () => void;
  readonly onTurnDown: () => void;
}) {
  const t = useTranslations('capture');
  const days = useDayWording();
  return (
    <div role="status">
      {day === undefined ? null : (
        <div className="bg-paper-raised border-outline shadow-row mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-[14px] border-2 py-1.5 ps-3.5 pe-2.5">
          <p className="text-label flex items-center gap-2 font-bold">
            <CalendarDays aria-hidden="true" focusable="false" size={18} className="shrink-0" />
            {t('spottedDate', { date: days.dated(day) })}
          </p>
          <div className="flex flex-wrap items-center gap-x-4">
            <Button onClick={onUse} className="min-h-11 px-4 py-1.5">
              {t('useSpottedDate')}
            </Button>
            <LinkButton onClick={onTurnDown}>{t('turnDownSpottedDate')}</LinkButton>
          </div>
        </div>
      )}
    </div>
  );
}
