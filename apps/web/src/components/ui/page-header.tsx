import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { cn } from '@/lib/utils';

export interface Crumb {
  readonly label: string;
  /** Left out for the page itself, the last crumb. */
  readonly href?: string;
}

/**
 * A page's head: breadcrumbs, a small label, the title (focus moves to it when the page opens),
 * a line of text, and a slot for actions. `accent` is the last words of the title, set in teal
 * or in an area's deep ink.
 */
export function PageHeader({
  title,
  accent,
  accentInk = 'var(--primary-text)',
  eyebrow,
  description,
  breadcrumbs,
  actions,
  className,
  titleClassName,
}: {
  readonly title: string;
  readonly accent?: string;
  /** A CSS colour for the accent word: a variable such as `var(--area-assets-deep)`. */
  readonly accentInk?: string;
  readonly eyebrow?: string;
  readonly description?: ReactNode;
  readonly breadcrumbs?: readonly Crumb[];
  readonly actions?: ReactNode;
  readonly className?: string;
  /** Sets the title's size where the page's title is not the default one. */
  readonly titleClassName?: string;
}) {
  const t = useTranslations('pageHeader');
  return (
    <header data-slot="page-header" className={cn('grid gap-3 lg:gap-7', className)}>
      {breadcrumbs === undefined || breadcrumbs.length === 0 ? null : (
        <nav aria-label={t('breadcrumbs')}>
          <ol className="flex flex-wrap items-center gap-x-2 text-label font-bold">
            {breadcrumbs.map(({ label, href }, index) => (
              <li key={`${label}-${index.toString()}`} className="flex items-center gap-2">
                {index === 0 ? null : (
                  <span aria-hidden="true" className="text-muted-foreground">
                    /
                  </span>
                )}
                {href === undefined ? (
                  <span aria-current="page" className="text-muted-foreground">
                    {label}
                  </span>
                ) : (
                  <Link
                    href={href}
                    className="text-primary-text hover:text-primary-deep underline underline-offset-2"
                  >
                    {label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid min-w-0 gap-2">
          {eyebrow === undefined ? null : (
            <p className="text-primary-text text-eyebrow font-extrabold tracking-[0.1em] uppercase">
              {eyebrow}
            </p>
          )}
          <FocusedHeading {...(titleClassName !== undefined && { className: titleClassName })}>
            {title}
            {accent === undefined ? null : (
              <>
                {' '}
                <span style={{ color: accentInk }}>{accent}</span>
              </>
            )}
          </FocusedHeading>
          {description === undefined ? null : (
            <p className="text-muted-foreground text-body">{description}</p>
          )}
        </div>
        {actions === undefined ? null : <div className="flex flex-wrap gap-2.5">{actions}</div>}
      </div>
    </header>
  );
}
