import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A multi-line text input, for notes and details. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'bg-background w-full rounded-md border px-3 py-2 text-base',
        'aria-[invalid=true]:border-destructive',
        className,
      )}
      rows={3}
      {...props}
    />
  );
}
