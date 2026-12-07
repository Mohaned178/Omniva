'use client';

import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedOption {
  readonly value: string;
  readonly label: ReactNode;
}

/** The Calendar's switcher is 48px tall with 44px segments; Settings' is 44px with 40px segments. */
const SEGMENT_HEIGHT = { default: 'min-h-11', compact: 'min-h-10' } as const;

/**
 * A row of connected choices where exactly one is selected (Figma "Segmented", "View switcher").
 * It is a radio group: one Tab stop, the arrow keys move the choice, and the screen reader hears
 * "radio button, 2 of 3". The selected segment is filled and its text turns white. `label` names
 * the group.
 */
export function SegmentedControl({
  label,
  options,
  size = 'default',
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroupPrimitive.Root>, 'aria-label' | 'children'> & {
  readonly label: string;
  readonly options: readonly SegmentedOption[];
  readonly size?: keyof typeof SEGMENT_HEIGHT;
}) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="segmented-control"
      aria-label={label}
      orientation="horizontal"
      className={cn(
        'border-outline bg-card inline-flex w-fit max-w-full flex-wrap rounded-md border-2',
        className,
      )}
      {...props}
    >
      {options.map(({ value, label: optionLabel }) => (
        <RadioGroupPrimitive.Item
          key={value}
          value={value}
          data-slot="segmented-option"
          className={cn(
            'text-label text-foreground relative inline-flex items-center px-4 first:rounded-s-[10px] last:rounded-e-[10px] focus-visible:z-10',
            'data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=unchecked]:hover:bg-muted',
            SEGMENT_HEIGHT[size],
          )}
        >
          {optionLabel}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
