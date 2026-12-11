'use client';

import { useId } from 'react';
import { Switch } from '@/components/ui/switch';

/** A setting that is on or off: its name and a quiet line about it, and the switch (Figma "Switch row"). */
export function SwitchRow({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}) {
  const labelId = useId();
  const hintId = useId();
  return (
    <div className="flex items-center gap-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span id={labelId} className="text-label">
          {label}
        </span>
        {hint === undefined ? null : (
          <span id={hintId} className="text-secondary text-muted-foreground">
            {hint}
          </span>
        )}
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-labelledby={labelId}
        aria-describedby={hint === undefined ? undefined : hintId}
        {...(disabled !== undefined && { disabled })}
      />
    </div>
  );
}
