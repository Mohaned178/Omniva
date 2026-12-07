import type { ReactNode } from 'react';
import { Mascot } from '@/components/art/mascot';
import { cn } from '@/lib/utils';

/**
 * An empty list that teaches: a small picture, one plain line on what goes here, and one direct
 * action (pass a ButtonLink or Button as `action`).
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  readonly title: string;
  readonly description: string;
  readonly action: ReactNode;
  readonly className?: string;
}) {
  return (
    <section
      data-slot="empty-state"
      className={cn(
        'bg-card border-outline mx-auto grid w-full max-w-[536px] justify-items-center gap-3.5 text-center rounded-[28px] border-2 px-6 py-10 shadow-(--shadow-card) sm:px-11 sm:py-14',
        className,
      )}
    >
      <Mascot />
      <h2 className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-page-title">
        {title}
      </h2>
      <p className="text-muted-foreground text-[length:var(--text-body)]">{description}</p>
      <div className="pt-1">{action}</div>
    </section>
  );
}
