import { cn } from '@/lib/utils';

const VARIANTS = {
  // Teal means "you can press this" (ADR 0022).
  primary: 'bg-primary text-primary-foreground hover:bg-primary-deep',
  outline: 'bg-card text-foreground hover:bg-muted',
  // For what cannot be undone: it asks first, and says so in red.
  destructive:
    'bg-destructive-tint text-destructive border-destructive hover:bg-destructive hover:text-card',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

/** The one place the button look is defined, shared by buttons and links styled as buttons. */
export function buttonClassName(variant: ButtonVariant, className?: string): string {
  return cn(
    'lift border-outline shadow-row text-button inline-flex items-center justify-center gap-2 rounded-md border-2 px-5 py-3',
    VARIANTS[variant],
    className,
  );
}
