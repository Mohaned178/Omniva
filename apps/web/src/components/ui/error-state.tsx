import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Calm words and a "Try again" button that asks for the data again. */
export function ErrorState({
  message,
  onRetry,
  className,
}: {
  readonly message?: string | undefined;
  readonly onRetry?: () => void;
  readonly className?: string;
}) {
  const t = useTranslations('states');
  return (
    <div role="alert" className={cn('grid justify-items-start gap-3', className)}>
      <p>{message ?? t('unavailable')}</p>
      {onRetry === undefined ? null : (
        <Button variant="outline" onClick={onRetry}>
          {t('tryAgain')}
        </Button>
      )}
    </div>
  );
}
