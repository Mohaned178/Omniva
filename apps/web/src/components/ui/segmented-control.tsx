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
 * Where a group that would not fit one row lays itself out as a grid of two columns instead, never
 * leaving a half-filled row (an odd last segment takes the whole row). It is measured against the
 * space the group is in (a container query), not the screen, so a narrow card on a wide screen
 * gets it too. Without it, the group is one row that wraps.
 */
const GRID_BELOW = {
  narrow: {
    group: '@container',
    // The rounding on the ends of a single row. In the grid the group's own clipped corners are the only ones.
    ends: '@[380px]:first:rounded-s-[10px] @[380px]:last-of-type:rounded-e-[10px]',
    root: 'grid w-full grid-cols-2 gap-0.5 overflow-hidden bg-border @[380px]:inline-flex @[380px]:w-fit @[380px]:gap-0 @[380px]:overflow-visible @[380px]:bg-card',
  },
  wide: {
    group: '@container',
    ends: '@[620px]:first:rounded-s-[10px] @[620px]:last-of-type:rounded-e-[10px]',
    root: 'grid w-full grid-cols-2 gap-0.5 overflow-hidden bg-border @[620px]:inline-flex @[620px]:w-fit @[620px]:gap-0 @[620px]:overflow-visible @[620px]:bg-card',
  },
} as const;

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
  gridBelow,
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroupPrimitive.Root>, 'aria-label' | 'children'> & {
  readonly label: string;
  readonly options: readonly SegmentedOption[];
  readonly size?: keyof typeof SEGMENT_HEIGHT;
  /** Lays the group out as two columns when its space is narrower than the group needs. */
  readonly gridBelow?: keyof typeof GRID_BELOW;
}) {
  const group = (
    <RadioGroupPrimitive.Root
      data-slot="segmented-control"
      aria-label={label}
      orientation="horizontal"
      className={cn(
        'border-outline bg-card inline-flex w-fit max-w-full flex-wrap rounded-md border-2',
        gridBelow !== undefined && GRID_BELOW[gridBelow].root,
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
            // last-of-type, not last-child: inside a form Radix adds a hidden input after each item.
            'text-label text-foreground bg-card relative inline-flex items-center justify-center px-4 text-center focus-visible:z-10',
            gridBelow === undefined
              ? 'first:rounded-s-[10px] last-of-type:rounded-e-[10px]'
              : GRID_BELOW[gridBelow].ends,
            gridBelow !== undefined && '[&:last-of-type:nth-of-type(odd)]:col-span-2',
            'data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=unchecked]:hover:bg-muted',
            SEGMENT_HEIGHT[size],
          )}
        >
          {optionLabel}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
  return gridBelow === undefined ? (
    group
  ) : (
    <div className={GRID_BELOW[gridBelow].group}>{group}</div>
  );
}
