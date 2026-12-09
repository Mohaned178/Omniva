import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const SIZES = {
  // Sits in a line of text, so it keeps that line's size and height.
  inline: '',
  // A 44px target in teal bold words, for an action standing on its own.
  target: 'text-label inline-flex min-h-11 items-center',
} as const;

/**
 * A button that looks like a link: teal words, underlined. For an action that changes the page
 * rather than going elsewhere ("Rearrange", "Not sure?"); a real link stays a link. Teal means
 * "you can press this" (ADR 0022).
 */
export function LinkButton({
  size = 'target',
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'type'> & { readonly size?: keyof typeof SIZES }) {
  return (
    <button
      type="button"
      className={cn(
        'text-primary-text underline underline-offset-2 disabled:opacity-60',
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
