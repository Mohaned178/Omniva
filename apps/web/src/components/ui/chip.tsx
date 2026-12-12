'use client';

import { Check } from '@/components/icons';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A group of chips: buttons that stay pressed, for filters. Any number can be pressed at once.
 * `label` names the group for a screen reader (for example "Show"). Each chip is its own Tab stop,
 * as with any row of buttons.
 */
export function ChipGroup({
  label,
  className,
  value,
  defaultValue,
  onValueChange,
  children,
}: {
  readonly label: string;
  /** The values of the pressed chips. */
  readonly value?: string[];
  readonly defaultValue?: string[];
  readonly onValueChange?: (value: string[]) => void;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="chip-group"
      type="multiple"
      rovingFocus={false}
      // Radix would call this a toolbar, which promises arrow-key movement the chips don't have.
      role="group"
      aria-label={label}
      className={cn('flex flex-wrap gap-2', className)}
      {...(value !== undefined && { value })}
      {...(defaultValue !== undefined && { defaultValue })}
      {...(onValueChange !== undefined && { onValueChange })}
    >
      {children}
    </ToggleGroupPrimitive.Root>
  );
}

/**
 * One chip. Pressed is shown by a teal fill, white text and a tick, so it never rests on colour alone; the
 * button carries `aria-pressed`. At least 44px tall.
 */
export function Chip({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof ToggleGroupPrimitive.Item>, 'asChild'>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="chip"
      className={cn(
        'border-outline bg-card text-foreground text-label inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 py-2',
        'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=off]:hover:bg-muted',
        className,
      )}
      {...props}
    >
      <Check
        aria-hidden="true"
        focusable="false"
        size={14}
        strokeWidth={3}
        className="hidden shrink-0 in-data-[state=on]:block"
      />
      {children}
    </ToggleGroupPrimitive.Item>
  );
}
