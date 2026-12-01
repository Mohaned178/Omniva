'use client';

import { formatRecurrenceRule, parseRecurrenceRule } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { useCycleWords } from './use-cycle-words';

/** The cycles most commitments have: monthly, quarterly, half-yearly and yearly. */
const COMMON_CYCLES = [
  { frequency: 'monthly', interval: 1 },
  { frequency: 'monthly', interval: 3 },
  { frequency: 'monthly', interval: 6 },
  { frequency: 'yearly', interval: 1 },
] as const;

interface CycleFieldProps {
  /** The cycle as a rule (`FREQ=MONTHLY;INTERVAL=1`), or empty when it has none yet. */
  readonly rule: string;
  readonly onRuleChange: (rule: string) => void;
  readonly isAutoRenewing: boolean;
  readonly onAutoRenewingChange: (isAutoRenewing: boolean) => void;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
}

/**
 * How often a renewing commitment renews, and whether it does so on its own (GLOSSARY.md,
 * Recurrence, Auto-renewing). Without a cycle, All recurring cannot count it.
 */
export function CycleField({
  rule,
  onRuleChange,
  isAutoRenewing,
  onAutoRenewingChange,
  error,
}: CycleFieldProps) {
  const t = useTranslations('recurring.cycleField');
  const cycleWords = useCycleWords();
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const offered = COMMON_CYCLES.map((cycle) => formatRecurrenceRule(cycle));
  // A cycle set elsewhere, such as through the API, stays visible and selected.
  const options = rule === '' || offered.includes(rule) ? offered : [...offered, rule];

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-select`}>{t('label')}</Label>
      <select
        id={`${id}-select`}
        value={rule}
        onChange={(event) => {
          onRuleChange(event.target.value);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, error && errorId].filter(Boolean).join(' ')}
        className="bg-background rounded-md border px-3 py-2 text-base"
      >
        <option value="">{t('none')}</option>
        {options.map((option) => {
          const cycle = parseRecurrenceRule(option);
          return (
            <option key={option} value={option}>
              {cycle === undefined ? option : cycleWords(cycle)}
            </option>
          );
        })}
      </select>
      <p id={hintId} className="text-muted-foreground text-sm">
        {t('hint')}
      </p>
      {error ? (
        <p id={errorId} className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {rule === '' ? null : (
        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isAutoRenewing}
              onChange={(event) => {
                onAutoRenewingChange(event.target.checked);
              }}
            />
            <span>{t('autoRenewing')}</span>
          </label>
          <p className="text-muted-foreground ms-6 text-sm">{t('autoRenewingHint')}</p>
        </div>
      )}
    </div>
  );
}
