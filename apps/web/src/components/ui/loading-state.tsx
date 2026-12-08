import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const SHAPES = {
  lines: ['w-full', 'w-5/6', 'w-2/3'],
  rows: ['h-14', 'h-14', 'h-14'],
  card: ['h-40'],
} as const;

/**
 * A calm placeholder while data loads, in the page's own shape so nothing jumps. It says
 * "Loading…" in words for assistive tech and sighted users; the bars only pulse when motion
 * is allowed.
 */
export function LoadingState({
  shape = 'lines',
  label,
  className,
}: {
  readonly shape?: keyof typeof SHAPES | undefined;
  /** Overrides the default words, e.g. "Loading activity…". */
  readonly label?: string | undefined;
  readonly className?: string;
}) {
  const t = useTranslations('states');
  return (
    <div role="status" className={cn('grid gap-3', className)}>
      <p className="text-muted-foreground">{label ?? t('loading')}</p>
      <div aria-hidden="true" className="grid gap-2.5">
        {SHAPES[shape].map((size, index) => (
          <div
            key={index}
            className={cn(
              'bg-muted border-divider-soft rounded-md border motion-safe:animate-pulse',
              shape === 'lines' ? 'h-3.5' : '',
              size,
            )}
          />
        ))}
      </div>
    </div>
  );
}
