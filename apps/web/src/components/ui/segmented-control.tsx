'use client';

import { Check } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedOption {
  readonly value: string;
  readonly label: ReactNode;
}

/**
 * A row of connected choices where exactly one is selected (Figma "Segmented", "View switcher").
 * It is a radio group: one Tab stop, the arrow keys move the choice, and the screen reader hears
 * "radio button, 2 of 3". The selected segment is filled and ticked, so it is not shown by colour
 * alone. `label` names the group.
 */
export function SegmentedControl({
  label,
  options,
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroupPrimitive.Root>, 'aria-label' | 'children'> & {
  readonly label: string;
  readonly options: readonly SegmentedOption[];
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
          className="relative focus-visible:z-10 first:rounded-s-[10px] last:rounded-e-[10px] text-label text-foreground hover:bg-muted data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground inline-flex min-h-11 items-center gap-1.5 px-4"
        >
          <Check
            aria-hidden="true"
            focusable="false"
            size={14}
            strokeWidth={3}
            className="hidden shrink-0 in-data-[state=checked]:block"
          />
          {optionLabel}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
