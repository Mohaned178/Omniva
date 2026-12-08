'use client';

import { formatRecurrenceRule, parseRecurrenceRule } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { FORM_INPUT_CLASS } from '@/components/records/form-styles';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useCycleWords } from './use-cycle-words';

/** The three cycles the segments name; every other cycle is under "Other…". */
const SEGMENTS = [
  { key: 'week', rule: formatRecurrenceRule({ frequency: 'weekly', interval: 1 }) },
  { key: 'month', rule: formatRecurrenceRule({ frequency: 'monthly', interval: 1 }) },
  { key: 'year', rule: formatRecurrenceRule({ frequency: 'yearly', interval: 1 }) },
] as const;

/** The cycles the "Other…" choice lists: the usual ones, which the segments and it share. */
const COMMON_CYCLES = [
  { frequency: 'monthly', interval: 1 },
  { frequency: 'monthly', interval: 3 },
  { frequency: 'monthly', interval: 6 },
  { frequency: 'yearly', interval: 1 },
] as const;

const OTHER = 'other';

interface CycleFieldProps {
  /** The cycle as a rule (`FREQ=MONTHLY;INTERVAL=1`), or empty when it has none yet. */
  readonly rule: string;
  readonly onRuleChange: (rule: string) => void;
  readonly isAutoRenewing: boolean;
  readonly onAutoRenewingChange: (isAutoRenewing: boolean) => void;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
  /** Whether the renewal date is not yet an exact day, which the cycle needs. */
  readonly needsExactDate: boolean;
}

/**
 * How often a renewing commitment renews, and whether it does so on its own (GLOSSARY.md,
 * Recurrence, Auto-renewing): Week, Month or Year, or "Other…" for any other cycle, including
 * none. Without a cycle, All recurring cannot count it.
 */
export function CycleField({
  rule,
  onRuleChange,
  isAutoRenewing,
  onAutoRenewingChange,
  error,
  needsExactDate,
}: CycleFieldProps) {
  const t = useTranslations('recurring.cycleField');
  const cycleWords = useCycleWords();
  const id = useId();
  const noteId = `${id}-note`;
  const errorId = `${id}-error`;
  const [isOtherChosen, setIsOtherChosen] = useState(false);
  const segment = SEGMENTS.find((candidate) => candidate.rule === rule);
  const showsOther = isOtherChosen || (rule !== '' && segment === undefined);
  const offered = COMMON_CYCLES.map((cycle) => formatRecurrenceRule(cycle));
  // A cycle set elsewhere, such as through the API, stays visible and selected.
  const options = rule === '' || offered.includes(rule) ? offered : [...offered, rule];

  return (
    <div className="grid gap-2">
      <span aria-hidden="true" className="text-sm font-bold">
        {t('every')}
      </span>
      <SegmentedControl
        label={t('label')}
        aria-describedby={[noteId, error && errorId].filter(Boolean).join(' ')}
        value={showsOther ? OTHER : (segment?.rule ?? '')}
        onValueChange={(next) => {
          setIsOtherChosen(next === OTHER);
          if (next !== OTHER) onRuleChange(next);
        }}
        options={[
          ...SEGMENTS.map(({ key, rule: value }) => ({ value, label: t(key) })),
          { value: OTHER, label: t('other') },
        ]}
      />
      {showsOther ? (
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-select`}>{t('otherLabel')}</Label>
          <Select
            id={`${id}-select`}
            value={rule}
            onChange={(event) => {
              const next = event.target.value;
              // A cycle a segment names is shown there.
              setIsOtherChosen(!SEGMENTS.some((candidate) => candidate.rule === next));
              onRuleChange(next);
            }}
            aria-invalid={error ? true : undefined}
            className={`${FORM_INPUT_CLASS} sm:max-w-xs`}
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
          </Select>
        </div>
      ) : null}
      <p id={noteId} className="text-secondary text-muted-foreground">
        {t('note')}
        {rule !== '' && needsExactDate ? ` ${t('hint')}` : ''}
      </p>
      {error ? (
        <p id={errorId} className="text-secondary text-destructive">
          {error}
        </p>
      ) : null}
      {rule === '' ? null : (
        <div className="grid gap-1">
          <div className="flex items-center gap-3">
            <Switch
              id={`${id}-auto`}
              checked={isAutoRenewing}
              onCheckedChange={onAutoRenewingChange}
              aria-describedby={`${id}-auto-hint`}
            />
            <Label htmlFor={`${id}-auto`}>{t('autoRenewing')}</Label>
          </div>
          <p id={`${id}-auto-hint`} className="text-secondary text-muted-foreground">
            {t('autoRenewingHint')}
          </p>
        </div>
      )}
    </div>
  );
}
