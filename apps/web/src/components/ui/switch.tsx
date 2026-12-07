'use client';

import { Switch as SwitchPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * An on/off switch (Figma settings: 48 by 28, ink outline, teal when on). It is a real
 * `role="switch"` button, so the state is announced, and the thumb's side shows it as well as the
 * colour. Give it a visible label with `aria-labelledby` or a `<label htmlFor>`.
 */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'border-outline bg-muted data-[state=checked]:bg-primary relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 px-[3px] shadow-[2px_2px_0_var(--outline)]',
        // The drawn switch is 28px tall; this reaches a 44px target without changing the look (the
        // pseudo-element is positioned from the padding box, inside the 2px border).
        'after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-[""]',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'bg-card border-outline pointer-events-none block size-[18px] rounded-full border-2',
          'motion-safe:transition-transform data-[state=checked]:translate-x-5 rtl:data-[state=checked]:-translate-x-5',
        )}
      />
    </SwitchPrimitive.Root>
  );
}
