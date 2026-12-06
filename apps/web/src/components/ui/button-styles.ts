import { cn } from '@/lib/utils';

const VARIANTS = {
  // Teal means "you can press this" (ADR 0022).
  primary: 'bg-primary text-primary-foreground hover:bg-primary-deep',
  outline: 'bg-card text-foreground hover:bg-muted',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

/** The one place the button look is defined, shared by buttons and links styled as buttons. */
export function buttonClassName(variant: ButtonVariant, className?: string): string {
  return cn(
    'lift border-outline inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 px-5 py-2 font-extrabold',
    VARIANTS[variant],
    className,
  );
}
