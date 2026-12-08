'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { FORM_INPUT_CLASS } from './form-styles';

/** Every lead time the "Other…" choice offers, in days: from the day itself to about six months. */
const ALL_LEADS = [0, 1, 3, 7, 14, 30, 60, 90, 180] as const;
const WEEK = 7;
const ON_THE_DAY = 0;
const NO_REMINDER = 'none';
/** Matches no segment: a lead the segments do not name is set in the list under them. */
const NO_SEGMENT = '';

interface RemindMeFieldProps {
  /** The visible label's id, which describes the choice (the Key date it is for). */
  readonly describedBy: string;
  /** Days before as text, or empty for no reminder. */
  readonly daysBefore: string;
  readonly onChange: (daysBefore: string) => void;
  /** The lead the Type suggests for this date; none when it suggests no reminder. */
  readonly suggested: number | undefined;
  /** What to call the kind of record in the reason ("subscriptions"). */
  readonly typesWording: string;
  /** Whether the reason adds "so there is time to cancel". */
  readonly isCancellable: boolean;
}

/**
 * A Key date's reminder as a few connected choices (spec D23, D47): the suggested lead first,
 * a week, the day itself, none, and "Other…" for any other lead the API holds.
 */
export function RemindMeField({
  describedBy,
  daysBefore,
  onChange,
  suggested,
  typesWording,
  isCancellable,
}: RemindMeFieldProps) {
  const t = useTranslations('records.form.remind');
  const selectId = useId();
  const [isOtherChosen, setIsOtherChosen] = useState(false);
  const leads = [...new Set([...(suggested === undefined ? [] : [suggested]), WEEK, ON_THE_DAY])];
  const current = daysBefore === '' ? undefined : Number(daysBefore);
  const isShown = current === undefined || leads.includes(current);
  const showsOther = isOtherChosen || !isShown;
  const value = showsOther ? NO_SEGMENT : current === undefined ? NO_REMINDER : String(current);
  const offered = [...new Set([...ALL_LEADS, ...(current === undefined ? [] : [current])])].sort(
    (a, b) => a - b,
  );

  return (
    <div className="grid gap-2">
      <span aria-hidden="true" className="text-sm font-bold">
        {t('label')}
      </span>
      <SegmentedControl
        label={t('label')}
        gridBelow="wide"
        aria-describedby={describedBy}
        value={value}
        onValueChange={(next) => {
          setIsOtherChosen(false);
          onChange(next === NO_REMINDER ? '' : next);
        }}
        options={[
          ...leads.map((days) => ({
            value: String(days),
            label:
              days === suggested
                ? t('suggested', { lead: t('lead', { days }) })
                : t('lead', { days }),
          })),
          { value: NO_REMINDER, label: t('none') },
        ]}
      />
      {showsOther ? null : (
        <button
          type="button"
          onClick={() => {
            setIsOtherChosen(true);
          }}
          className="text-primary-text text-label -my-2.5 inline-flex min-h-11 items-center self-start font-bold underline underline-offset-2"
        >
          {t('anotherTime')}
        </button>
      )}
      {showsOther ? (
        <div className="grid gap-1.5">
          <Label htmlFor={selectId}>{t('otherLabel')}</Label>
          <Select
            id={selectId}
            value={daysBefore}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            className={`${FORM_INPUT_CLASS} sm:max-w-xs`}
          >
            <option value="">{t('none')}</option>
            {offered.map((days) => (
              <option key={days} value={String(days)}>
                {t('lead', { days })}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
      {suggested === undefined ? null : (
        <p className="text-secondary text-muted-foreground">
          {t(isCancellable ? 'reasonCancel' : 'reason', {
            types: typesWording,
            lead: t('leadInSentence', { days: suggested }),
          })}
        </p>
      )}
    </div>
  );
}
