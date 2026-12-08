'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { AreaMark } from '@/components/ui/area-mark';
import { modulePath } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { navCurrentClassName } from './nav-item-styles';

/**
 * One area as a link: its ink square, its name and a quiet count of the records in it. `name` is
 * what shows; `fullName` is what a screen reader hears, and the visible text stays inside it so
 * the accessible name holds the label (WCAG 2.5.3). `className` sets the row's layout; the
 * current area takes the teal tint and the others a quiet hover.
 */
export function AreaLink({
  module,
  name,
  fullName,
  count,
  current,
  onClick,
  className,
  markClassName,
}: {
  readonly module: LifeModule;
  readonly name: string;
  readonly fullName: string;
  readonly count: number | undefined;
  readonly current: boolean;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly markClassName?: string;
}) {
  const t = useTranslations('appShell.nav');
  const rest = fullName.startsWith(name)
    ? fullName.slice(name.length)
    : t('fullNameAfterShort', { full: fullName });
  return (
    <Link
      href={modulePath(module)}
      aria-current={current ? 'page' : undefined}
      {...(onClick === undefined ? {} : { onClick })}
      className={cn(
        'text-foreground flex items-center transition-colors',
        navCurrentClassName(current),
        className,
      )}
    >
      <AreaMark module={module} className={markClassName} />
      <span className="min-w-0 flex-1 truncate">
        {name}
        {rest === '' ? null : <span className="sr-only">{rest}</span>}
      </span>
      {count !== undefined && (
        <>
          <span aria-hidden="true" className="text-secondary text-faint-foreground">
            {count}
          </span>
          <span className="sr-only">{t('areaRecordsAfterName', { count })}</span>
        </>
      )}
    </Link>
  );
}
