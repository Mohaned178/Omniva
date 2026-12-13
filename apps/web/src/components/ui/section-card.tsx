import type { RisoIcon } from '@/components/icons';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type HeadingLevel = 'h2' | 'h3' | 'h4';

/**
 * A section card: white paper, a 2px ink outline and the offset print shadow (Figma "Card: …").
 * The title is a heading whose level the page chooses, so the outline of the page stays right.
 */
export function SectionCard({
  title,
  icon: Icon,
  as: Heading = 'h2',
  description,
  action,
  className,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & {
  readonly title: ReactNode;
  /** A line icon before the title. Decorative: the title carries the meaning. */
  readonly icon?: RisoIcon;
  readonly as?: HeadingLevel;
  /** A quiet line under the title. */
  readonly description?: ReactNode;
  /** A link or button at the end of the title row ("Add file"). */
  readonly action?: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      data-slot="section-card"
      aria-labelledby={headingId}
      className={cn(
        'bg-card text-card-foreground border-outline flex flex-col gap-3 rounded-[22px] border-2 p-6 shadow-card',
        className,
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon === undefined ? null : (
            <Icon
              aria-hidden="true"
              focusable="false"
              size={22}
              strokeWidth={1.8}
              className="shrink-0"
            />
          )}
          <Heading id={headingId} className="font-display text-card-title min-w-0">
            {title}
          </Heading>
        </div>
        {action === undefined ? null : (
          <div className="text-label shrink-0 [&_a]:-my-2.5 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
            {action}
          </div>
        )}
      </div>
      {description === undefined ? null : (
        <p className="text-secondary text-muted-foreground">{description}</p>
      )}
      {children}
    </section>
  );
}
