import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A native select, which is labelled and keyboard-operable on every device. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'bg-background w-full rounded-md border px-3 py-2 text-base',
        'aria-[invalid=true]:border-destructive',
        className,
      )}
      {...props}
    />
  );
}
