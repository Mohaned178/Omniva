'use client';

import { parseRecurrenceRule, type RecurrenceFrequency } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { FORM_INPUT_CLASS } from '@/components/records/form-styles';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  CUSTOM_CHOICE,
  CUSTOM_FREQUENCIES,
  OTHER_PRESET_RULES,
  SEGMENT_RULES,
  customCycleOf,
  customRuleOf,
  otherChoiceOf,
} from './cycle-choices';
import { useCycleWords } from './use-cycle-words';

const OTHER = 'other';
/** The value of the "No" segment, which Repeats has and a renewal's cycle does not. */
const NO_REPEAT = 'no';
const SEGMENT_KEYS = ['week', 'month', 'year'] as const;

interface CycleFieldProps {
  /**
   * `renewal` is an Obligation's cycle, which also says whether it renews on its own. `repeats` is
   * a Task's or Event's choice to come round again, with a No and nothing about renewing.
   */
  readonly variant?: 'renewal' | 'repeats';
  /** The cycle as a rule (`FREQ=MONTHLY;INTERVAL=1`), or empty when it has none yet. */
  readonly rule: string;
  readonly onRuleChange: (rule: string) => void;
  readonly isAutoRenewing: boolean;
  readonly onAutoRenewingChange: (isAutoRenewing: boolean) => void;
  /** The message for the field's current error, already translated. */
  readonly error?: string | undefined;
  /** Whether the renewal date is not yet an exact day, which the cycle needs. */
  readonly needsExactDate: boolean;
  /** Whether it is a payment (a loan), which is paid on a cycle rather than renewed. */
  readonly isPayment?: boolean;
}

/**
 * How often a renewing commitment renews, and whether it does so on its own (GLOSSARY.md,
 * Recurrence, Auto-renewing): Week, Month or Year, or "Other…" for every 3 or 6 months, a custom
 * rule, or none. Without a cycle, All recurring cannot count it.
 */
export function CycleField({
  variant = 'renewal',
  rule,
  onRuleChange,
  isAutoRenewing,
  onAutoRenewingChange,
  error,
  needsExactDate,
  isPayment = false,
}: CycleFieldProps) {
  const t = useTranslations('recurring.cycleField');
  const isRepeats = variant === 'repeats';
  const id = useId();
  const noteId = `${id}-note`;
  const errorId = `${id}-error`;
  const [isOtherChosen, setIsOtherChosen] = useState(false);
  const segment = SEGMENT_KEYS.find((key) => SEGMENT_RULES[key] === rule);
  const showsOther = isOtherChosen || (rule !== '' && segment === undefined);
  const unchosen = isRepeats ? NO_REPEAT : '';

  return (
    <div className="grid gap-2">
      <span aria-hidden="true" className="text-sm font-bold">
        {t(isRepeats ? 'repeats' : 'every')}
      </span>
      <SegmentedControl
        label={t(isRepeats ? 'repeatsLabel' : isPayment ? 'paymentLabel' : 'label')}
        gridBelow="narrow"
        aria-describedby={[noteId, error && errorId].filter(Boolean).join(' ')}
        value={showsOther ? OTHER : segment === undefined ? unchosen : SEGMENT_RULES[segment]}
        onValueChange={(next) => {
          setIsOtherChosen(next === OTHER);
          if (next !== OTHER) onRuleChange(next === NO_REPEAT ? '' : next);
        }}
        options={[
          ...(isRepeats ? [{ value: NO_REPEAT, label: t('no') }] : []),
          ...SEGMENT_KEYS.map((key) => ({ value: SEGMENT_RULES[key], label: t(key) })),
          { value: OTHER, label: t('other') },
        ]}
      />
      {showsOther ? (
        <OtherCycle rule={rule} onRuleChange={onRuleChange} isInvalid={error !== undefined} />
      ) : null}
      <p id={noteId} className="text-secondary text-muted-foreground">
        {t(isRepeats ? 'repeatsNote' : 'note')}
        {rule !== '' && needsExactDate
          ? ` ${t(isRepeats ? 'repeatsHint' : isPayment ? 'paymentHint' : 'hint')}`
          : ''}
      </p>
      {error ? (
        <p id={errorId} className="text-secondary text-destructive">
          {error}
        </p>
      ) : null}
      {rule === '' || isRepeats ? null : (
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

/** What "Other…" opens: no cycle, every 3 or 6 months, or a cycle of the user's own. */
function OtherCycle({
  rule,
  onRuleChange,
  isInvalid,
}: {
  readonly rule: string;
  readonly onRuleChange: (rule: string) => void;
  readonly isInvalid: boolean;
}) {
  const t = useTranslations('recurring.cycleField');
  const cycleWords = useCycleWords();
  const id = useId();
  const [isCustomChosen, setIsCustomChosen] = useState(otherChoiceOf(rule) === CUSTOM_CHOICE);
  const choice = isCustomChosen ? CUSTOM_CHOICE : otherChoiceOf(rule);
  const custom = customCycleOf(rule);
  const [intervalText, setIntervalText] = useState(String(custom.interval));
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(custom.frequency);

  function change(nextFrequency: RecurrenceFrequency, nextInterval: string): void {
    setFrequency(nextFrequency);
    setIntervalText(nextInterval);
    onRuleChange(customRuleOf(nextFrequency, nextInterval));
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-select`}>{t('otherLabel')}</Label>
        <Select
          id={`${id}-select`}
          value={choice}
          onChange={(event) => {
            const next = event.target.value;
            setIsCustomChosen(next === CUSTOM_CHOICE);
            if (next === CUSTOM_CHOICE) change(frequency, intervalText);
            else onRuleChange(next);
          }}
          aria-invalid={isInvalid ? true : undefined}
          className={`${FORM_INPUT_CLASS} sm:max-w-xs`}
        >
          <option value="">{t('none')}</option>
          {OTHER_PRESET_RULES.map((preset) => {
            const cycle = parseRecurrenceRule(preset);
            return (
              <option key={preset} value={preset}>
                {cycle === undefined ? preset : cycleWords(cycle)}
              </option>
            );
          })}
          <option value={CUSTOM_CHOICE}>{t('custom')}</option>
        </Select>
      </div>
      {choice === CUSTOM_CHOICE ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-interval`}>{t('customEvery')}</Label>
            <Input
              id={`${id}-interval`}
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={intervalText}
              onChange={(event) => {
                change(frequency, event.target.value);
              }}
              className={`${FORM_INPUT_CLASS} w-24`}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-unit`}>{t('customUnit')}</Label>
            <Select
              id={`${id}-unit`}
              value={frequency}
              onChange={(event) => {
                const unit = CUSTOM_FREQUENCIES.find(
                  (candidate) => candidate === event.target.value,
                );
                if (unit !== undefined) change(unit, intervalText);
              }}
              className={`${FORM_INPUT_CLASS} w-auto`}
            >
              {CUSTOM_FREQUENCIES.map((unit) => (
                <option key={unit} value={unit}>
                  {t('unit', { frequency: unit, count: Number(intervalText) || 1 })}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}
    </div>
  );
}
