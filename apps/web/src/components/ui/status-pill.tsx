import { cva, type VariantProps } from 'class-variance-authority';
import type { RisoIcon } from '@/components/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A status pill: an ink outline, a tint fill, an icon and words. The words carry the meaning and
 * the icon backs them up, so the pill never relies on colour alone (Figma "Status pill").
 */
const pillVariants = cva(
  'inline-flex h-[27px] items-center gap-[5px] rounded-full border-[1.5px] border-outline ps-[9px] pe-[11px] text-xs font-bold whitespace-nowrap',
  {
    variants: {
      tone: {
        success: 'bg-success-tint text-success',
        warning: 'bg-warning-tint text-warning',
        destructive: 'bg-destructive-tint text-destructive',
        primary: 'bg-primary-tint text-primary-deep',
        quiet: 'bg-muted text-muted-foreground',
        /** A kind (Event, Reminder), not a status: no meaning in its colour. */
        neutral: 'bg-card text-foreground',
      },
    },
    defaultVariants: { tone: 'quiet' },
  },
);

export type PillTone = NonNullable<VariantProps<typeof pillVariants>['tone']>;

export function StatusPill({
  tone,
  icon: Icon,
  iconFill,
  children,
  className,
}: {
  readonly tone?: PillTone;
  readonly icon: RisoIcon;
  /** Fills the icon with its own colour, for a solid dot. */
  readonly iconFill?: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span data-slot="status-pill" className={cn(pillVariants({ tone }), className)}>
      <Icon
        aria-hidden="true"
        focusable="false"
        size={13}
        strokeWidth={1.3}
        fill={iconFill === true ? 'currentColor' : 'none'}
        className="shrink-0"
      />
      <span>{children}</span>
    </span>
  );
}
