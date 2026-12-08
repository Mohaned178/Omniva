import { useId } from 'react';
import { cn } from '@/lib/utils';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

/**
 * A filter as a 44px dropdown (Figma "Dropdown"): a native select, so it is labelled, reachable
 * by keyboard and opens the device's own picker, with the design's "▾" in place of the browser's
 * arrow. `label` names it for a screen reader; the chosen option is what the eye reads.
 */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  className,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly FilterOption[];
  readonly onChange: (value: string) => void;
  readonly className?: string;
}) {
  const id = useId();
  return (
    <span data-slot="filter-select" className={cn('relative inline-flex max-w-full', className)}>
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="border-outline bg-card text-foreground text-label hover:bg-muted h-11 max-w-full min-w-0 cursor-pointer appearance-none rounded-md border-2 ps-4 pe-8 [field-sizing:content]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <span
        aria-hidden="true"
        className="text-label pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-[10px]"
      >
        ▾
      </span>
    </span>
  );
}
