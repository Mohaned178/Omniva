'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  implausibleDatesIn,
  isCurrencyField,
  moneyFieldOf,
  type RecordView,
  type TypeDefinition,
} from '@omniva/schemas';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  calendarDateOf,
  longestReminderLead,
  parseRecurrenceRule,
  type ImplausibleDate,
} from '@omniva/domain-rules';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { ImplausibleDatesWarning } from '@/components/key-dates/implausible-dates-warning';
import { KeyDateField } from '@/components/key-dates/key-date-field';
import {
  ConnectionSuggestionFields,
  type ConfirmedLink,
} from '@/components/links/connection-suggestion-fields';
import { useCreateLink } from '@/components/links/link-queries';
import { captureKeys } from '@/components/capture/capture-queries';
import { CycleField } from '@/components/recurring/cycle-field';
import { api } from '@/lib/api';
import { recordPath, recordPathWithUnmadeLinks } from '@/lib/routes';
import {
  recordFormSchemaFor,
  recordFormValuesOf,
  type RecordFormOutput,
  type RecordFormValues,
} from './record-form-schema';
import { DateTimeField } from './date-time-field';
import { FIELD_KIND_INPUTS } from './field-kind-inputs';
import { recordKeys } from './record-queries';
import { useTypeWording } from './use-type-wording';

interface RecordFormProps {
  readonly type: TypeDefinition;
  readonly heading: string;
  /** The record being edited; a new record of the Type is created when there is none. */
  readonly record?: RecordView;
  /** Where Cancel goes. */
  readonly cancelPath: string;
  /** The Capture the new record sorts, which then leaves the Inbox; a new record only. */
  readonly captureId?: string;
  /** What the name starts as, such as the first line of the Capture being sorted. */
  readonly initialTitle?: string;
}

/** Creates or edits a record of any Type: one input for its name and one per field. */
export function RecordForm({
  type,
  heading,
  record,
  cancelPath,
  captureId,
  initialTitle,
}: RecordFormProps) {
  const t = useTranslations('records.form');
  const tCycle = useTranslations('recurring.cycleField');
  const wording = useTypeWording();
  const save = useSaveRecord(type, record, captureId);
  const [hasFailed, setHasFailed] = useState(false);
  const [implausible, setImplausible] = useState<readonly ImplausibleDate[]>([]);
  // The links the user confirmed from Omniva's suggestions; a new record only.
  const [confirmedLinks, setConfirmedLinks] = useState<readonly ConfirmedLink[]>([]);
  const {
    register,
    control,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecordFormValues, unknown, RecordFormOutput>({
    resolver: zodResolver(recordFormSchemaFor(type, record)),
    defaultValues: {
      ...recordFormValuesOf(type, record),
      ...(initialTitle !== undefined && { title: initialTitle }),
    },
  });

  /** Warns about dates that look like typos, and saves only once the user confirms them. */
  async function submit(values: RecordFormOutput): Promise<void> {
    setHasFailed(false);
    const found = implausibleDatesIn({
      type,
      fields: values.fields,
      today: calendarDateOf(new Date()),
      ...(record && { previousFields: record.fields }),
    });
    setImplausible(found);
    if (found.length > 0) return;
    setHasFailed(!(await save(values, { acknowledgeImplausibleDates: false, confirmedLinks })));
  }

  /** A reminder longer than the cycle would come before the previous renewal, so it is dropped. */
  function dropReminderBeyond(rule: string): void {
    const field = type.recurringKeyDateField;
    const cycle = parseRecurrenceRule(rule);
    if (field === undefined || cycle === undefined) return;
    const lead = getValues(`reminders.${field}`);
    if (lead !== '' && Number(lead) > longestReminderLead(cycle))
      setValue(`reminders.${field}`, '');
  }

  async function saveAsGiven(values: RecordFormOutput): Promise<void> {
    setHasFailed(!(await save(values, { acknowledgeImplausibleDates: true, confirmedLinks })));
  }

  return (
    <section>
      <h1 className="text-3xl font-semibold">{heading}</h1>
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="mt-8 max-w-xl space-y-5"
      >
        {hasFailed ? <FormAlert>{t('errors.saveFailed')}</FormAlert> : null}
        <FormField
          label={t('name')}
          autoComplete="off"
          error={
            errors.title
              ? errors.title.type === 'too_big'
                ? t('errors.tooLong')
                : t('errors.nameRequired')
              : undefined
          }
          {...register('title')}
        />
        {type.fields.map(({ key, kind }) => {
          const { inputType, inputMode, errorMessage } = FIELD_KIND_INPUTS[kind];
          // The Key date picker takes calendar dates; a start with a time has its own picker.
          if (type.keyDateFields.includes(key) && kind === 'date') {
            return (
              <Controller
                key={key}
                control={control}
                name={`fields.${key}`}
                render={({ field }) => (
                  <Controller
                    control={control}
                    name={`reminders.${key}`}
                    render={({ field: reminder }) => (
                      <KeyDateField
                        label={wording.fieldLabel(type.key, key)}
                        value={typeof field.value === 'string' ? field.value : ''}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        error={
                          errors.fields?.[key]
                            ? t(`errors.${errorMessage}`)
                            : errors.reminders?.[key]
                              ? tCycle('reminderTooEarly')
                              : undefined
                        }
                        reminder={{ daysBefore: reminder.value, onChange: reminder.onChange }}
                      />
                    )}
                  />
                )}
              />
            );
          }
          if (kind === 'datetime') {
            return (
              <Controller
                key={key}
                control={control}
                name={`fields.${key}`}
                render={({ field }) => (
                  <DateTimeField
                    label={wording.fieldLabel(type.key, key)}
                    value={typeof field.value === 'string' ? field.value : ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.fields?.[key] ? t(`errors.${errorMessage}`) : undefined}
                  />
                )}
              />
            );
          }
          // An amount is typed as a person writes it, so it is text with a decimal keyboard.
          const isAmount = moneyFieldOf(type, key) !== undefined;
          const message = fieldErrorKey(type, key, errorMessage);
          return (
            <FormField
              key={key}
              label={wording.fieldLabel(type.key, key)}
              type={isAmount ? 'text' : inputType}
              autoComplete="off"
              {...(isAmount
                ? { inputMode: 'decimal' as const }
                : inputMode !== undefined && { inputMode })}
              error={errors.fields?.[key] ? t(`errors.${message}`) : undefined}
              {...register(`fields.${key}`)}
            />
          );
        })}
        {type.cycleCost === undefined ? null : (
          <Controller
            control={control}
            name="cycle"
            render={({ field: cycle }) => (
              <Controller
                control={control}
                name="isAutoRenewing"
                render={({ field: autoRenewing }) => (
                  <CycleField
                    rule={cycle.value}
                    onRuleChange={(rule) => {
                      cycle.onChange(rule);
                      dropReminderBeyond(rule);
                    }}
                    isAutoRenewing={autoRenewing.value}
                    onAutoRenewingChange={autoRenewing.onChange}
                    error={errors.cycle ? tCycle('needsDate') : undefined}
                  />
                )}
              />
            )}
          />
        )}
        {record ? null : (
          <ConnectionSuggestionFields
            typeKey={type.key}
            confirmed={confirmedLinks}
            onChange={setConfirmedLinks}
          />
        )}
        {implausible.length > 0 ? (
          <ImplausibleDatesWarning
            type={type}
            found={implausible}
            onSaveAsGiven={() => void handleSubmit(saveAsGiven)()}
          />
        ) : null}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('saving') : t('save')}
          </Button>
          <Link href={cancelPath} className="underline">
            {t('cancel')}
          </Link>
        </div>
      </form>
    </section>
  );
}

/**
 * Saves the form's record, then shows it. Resolves to whether it saved; the API checks the
 * fields against the Type again, so a refusal is still possible.
 */
function useSaveRecord(
  type: TypeDefinition,
  record: RecordView | undefined,
  captureId: string | undefined,
) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const createLink = useCreateLink();

  return async (
    values: RecordFormOutput,
    {
      acknowledgeImplausibleDates,
      confirmedLinks,
    }: {
      readonly acknowledgeImplausibleDates: boolean;
      readonly confirmedLinks: readonly ConfirmedLink[];
    },
  ): Promise<boolean> => {
    const { data } = record
      ? await api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
          params: { path: { workspaceId, recordId: record.id } },
          body: {
            title: values.title,
            fields: values.fields,
            reminderRules: [...values.reminderRules],
            ...(values.recurrence !== undefined && { recurrence: values.recurrence }),
            acknowledgeImplausibleDates,
          },
        })
      : captureId !== undefined
        ? await api.POST('/v1/workspaces/{workspaceId}/captures/{captureId}/sort', {
            params: { path: { workspaceId, captureId } },
            body: {
              typeKey: type.key,
              title: values.title,
              fields: values.fields,
              reminderRules: [...values.reminderRules],
              acknowledgeImplausibleDates,
            },
          })
        : await api.POST('/v1/workspaces/{workspaceId}/records', {
            params: { path: { workspaceId } },
            body: {
              typeKey: type.key,
              title: values.title,
              fields: values.fields,
              reminderRules: [...values.reminderRules],
              // A new record has no cycle to clear, so it names one only when it has one.
              ...(values.recurrence !== undefined &&
                values.recurrence !== null && { recurrence: values.recurrence }),
              acknowledgeImplausibleDates,
            },
          });
    if (!data) return false;
    // The record is saved by now, so the user goes to its page whatever happens to the links
    // they confirmed; one that was not made is said there, where they can add it again.
    const made = await Promise.all(
      confirmedLinks.map(({ newRecordIs, relationship, candidateId }) =>
        newRecordIs === 'from'
          ? createLink(data.id, { relationship, toRecordId: candidateId })
          : createLink(candidateId, { relationship, toRecordId: data.id }),
      ),
    );
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
      // A sorted capture has left the Inbox.
      queryClient.invalidateQueries({ queryKey: captureKeys.all(workspaceId) }),
    ]);
    router.push(made.every(Boolean) ? recordPath(data.id) : recordPathWithUnmadeLinks(data.id));
    return true;
  };
}

/** Which of the form's error messages a field's problem is told in. */
function fieldErrorKey(
  type: TypeDefinition,
  key: string,
  ofKind: 'tooLong' | 'number' | 'date',
): 'amount' | 'currency' | 'tooLong' | 'number' | 'date' {
  if (moneyFieldOf(type, key) !== undefined) return 'amount';
  if (isCurrencyField(type, key)) return 'currency';
  return ofKind;
}
