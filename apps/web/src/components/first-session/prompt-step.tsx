'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { calendarDateOf, type ImplausibleDate } from '@omniva/domain-rules';
import { implausibleDatesIn, type TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ImplausibleDatesWarning } from '@/components/key-dates/implausible-dates-warning';
import { KeyDateField } from '@/components/key-dates/key-date-field';
import {
  ConnectionSuggestionFields,
  type ConfirmedLink,
} from '@/components/links/connection-suggestion-fields';
import { QueryStatus } from '@/components/records/query-status';
import {
  recordFormSchemaFor,
  recordFormValuesOf,
  type RecordFormOutput,
  type RecordFormValues,
} from '@/components/records/record-form-schema';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import type { PromptDefinition } from './first-session-prompts';
import { useSavePromptRecord } from './use-save-prompt-record';

interface PromptStepProps {
  readonly prompt: PromptDefinition;
  /** Which Prompt this is, counting from 1, and how many there are. */
  readonly number: number;
  readonly count: number;
  /** The Prompt was answered or skipped: on to the next. */
  readonly onDone: () => void;
}

/** One question of the First session: what the thing is and the one Key date that matters. */
export function PromptStep(props: PromptStepProps) {
  const types = useTypes();
  const type = types.data?.find(({ key }) => key === props.prompt.typeKey);
  // Types that loaded without the Prompt's Type are as unusable as Types that failed to load.
  if (type === undefined) {
    return <QueryStatus isError={types.isError || types.data !== undefined} />;
  }
  return <PromptForm key={props.prompt.id} type={type} {...props} />;
}

/**
 * The form's starting values: the Type's own default reminder for the one Key date asked
 * about, and none for the Type's other dates, which this Prompt does not ask for (spec B23).
 */
function startingValuesOf(type: TypeDefinition, keyDateField: string): RecordFormValues {
  const values = recordFormValuesOf(type, undefined);
  return {
    ...values,
    reminders: Object.fromEntries(
      Object.entries(values.reminders).map(([field, daysBefore]) => [
        field,
        field === keyDateField ? daysBefore : '',
      ]),
    ),
  };
}

function PromptForm({
  type,
  prompt,
  number,
  count,
  onDone,
}: PromptStepProps & { readonly type: TypeDefinition }) {
  const t = useTranslations('firstSession.prompt');
  const form = useTranslations('records.form');
  const words = useTranslations('firstSession.prompts');
  // Prompt ids are data, so their words are looked up by id at run time.
  const wordsOf = (part: 'question' | 'hint') => words(`${prompt.id}.${part}` as never);
  const wording = useTypeWording();
  const save = useSavePromptRecord(type);
  const [hasFailed, setHasFailed] = useState(false);
  const [hasUnmadeLinks, setHasUnmadeLinks] = useState(false);
  const [implausible, setImplausible] = useState<readonly ImplausibleDate[]>([]);
  const [confirmedLinks, setConfirmedLinks] = useState<readonly ConfirmedLink[]>([]);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecordFormValues, unknown, RecordFormOutput>({
    resolver: zodResolver(recordFormSchemaFor(type)),
    defaultValues: startingValuesOf(type, prompt.keyDateField),
  });

  async function saveWith(values: RecordFormOutput, isAcknowledged: boolean): Promise<void> {
    setHasFailed(false);
    const outcome = await save(values, {
      acknowledgeImplausibleDates: isAcknowledged,
      confirmedLinks,
    });
    if (outcome === 'failed') setHasFailed(true);
    else if (outcome === 'saved-without-links') setHasUnmadeLinks(true);
    else onDone();
  }

  /** Warns about a date that looks like a typo, and saves only once the user confirms it. */
  async function submit(values: RecordFormOutput): Promise<void> {
    const found = implausibleDatesIn({
      type,
      fields: values.fields,
      today: calendarDateOf(new Date()),
    });
    setImplausible(found);
    if (found.length === 0) await saveWith(values, false);
  }

  if (hasUnmadeLinks) {
    return (
      <section className="space-y-4">
        <FocusedHeading>{wordsOf('question')}</FocusedHeading>
        <FormAlert>{t('unmadeLinks')}</FormAlert>
        <Button onClick={onDone}>{t('continue')}</Button>
      </section>
    );
  }

  const dateLabel = wording.fieldLabel(type.key, prompt.keyDateField);
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <p className="text-muted-foreground text-sm">{t('progress', { number, count })}</p>
        <FocusedHeading>{wordsOf('question')}</FocusedHeading>
        <p className="text-muted-foreground">{wordsOf('hint')}</p>
      </div>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="max-w-xl space-y-5"
      >
        {hasFailed ? <FormAlert>{form('errors.saveFailed')}</FormAlert> : null}
        <FormField
          label={form('name')}
          autoComplete="off"
          error={
            errors.title
              ? errors.title.type === 'too_big'
                ? form('errors.tooLong')
                : form('errors.nameRequired')
              : undefined
          }
          {...register('title')}
        />
        <Controller
          control={control}
          name={`fields.${prompt.keyDateField}`}
          render={({ field }) => (
            <Controller
              control={control}
              name={`reminders.${prompt.keyDateField}`}
              render={({ field: reminder }) => (
                <div className="space-y-2">
                  <KeyDateField
                    label={dateLabel}
                    value={typeof field.value === 'string' ? field.value : ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.fields?.[prompt.keyDateField] ? form('errors.date') : undefined}
                    reminder={{ daysBefore: reminder.value, onChange: reminder.onChange }}
                  />
                  <p aria-live="polite" className="text-muted-foreground text-sm">
                    {reminder.value === ''
                      ? t('noReminder')
                      : t('reminderNote', { days: Number(reminder.value) })}
                  </p>
                </div>
              )}
            />
          )}
        />
        <ConnectionSuggestionFields
          typeKey={type.key}
          confirmed={confirmedLinks}
          onChange={setConfirmedLinks}
        />
        {implausible.length > 0 ? (
          <ImplausibleDatesWarning
            type={type}
            found={implausible}
            onSaveAsGiven={() => void handleSubmit((values) => saveWith(values, true))()}
          />
        ) : null}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? form('saving') : t('save')}
          </Button>
          <Button variant="outline" onClick={onDone} disabled={isSubmitting}>
            {t('skip')}
          </Button>
        </div>
      </form>
    </section>
  );
}
