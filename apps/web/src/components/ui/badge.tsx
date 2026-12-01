import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A status pill: a tint fill with deep text. Its words carry the meaning, never colour alone. */
const badgeVariants = cva(
  'inline-flex items-center justify-center gap-1 rounded-full border-2 border-transparent px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap',
  {
    variants: {
      variant: {
        success: 'bg-success-tint text-success',
        warning: 'bg-warning-tint text-warning',
        destructive: 'bg-destructive-tint text-destructive',
        outline: 'border-outline bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
