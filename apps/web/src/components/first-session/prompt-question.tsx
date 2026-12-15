'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  parseDateValue,
  parseRecurrenceRule,
  suggestedReminderLead,
  type ImplausibleDate,
} from '@omniva/domain-rules';
import { implausibleDatesIn, type TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { ImplausibleDatesWarning } from '@/components/key-dates/implausible-dates-warning';
import {
  ConnectionSuggestionFields,
  type ConfirmedLink,
} from '@/components/links/connection-suggestion-fields';
import { QueryStatus } from '@/components/ui/query-status';
import {
  recordFormSchemaFor,
  recordFormValuesOf,
  type RecordFormOutput,
  type RecordFormValues,
} from '@/components/records/record-form-schema';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { SEGMENT_RULES } from '@/components/recurring/cycle-choices';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  FIRST_SESSION_STEPS,
  FirstSessionCard,
  SCREEN_TITLE_CLASS,
  StepEyebrow,
} from './first-session-card';
import type { PromptDefinition } from './first-session-prompts';
import { KeyDateAnswer } from './key-date-answer';
import { useSavePromptRecord } from './use-save-prompt-record';

interface PromptQuestionProps {
  readonly prompt: PromptDefinition;
  /** Which Prompt this is, counting from 1, and how many there are. */
  readonly number: number;
  readonly count: number;
  /** The Prompt was answered or skipped: on to the next. */
  readonly onDone: () => void;
}

/** One question of the First session: what the thing is and the one Key date that matters. */
export function PromptQuestion(props: PromptQuestionProps) {
  const types = useTypes();
  const type = types.data?.find(({ key }) => key === props.prompt.typeKey);
  if (type === undefined) {
    // Types that loaded without the Prompt's Type are as unusable as Types that failed to load.
    const hasLoadedWithoutIt = types.data !== undefined;
    return <QueryStatus isError={types.isError || hasLoadedWithoutIt} />;
  }
  return <PromptForm key={props.prompt.id} type={type} {...props} />;
}

/**
 * The form's starting values: the Type's own default reminder for the one Key date asked
 * about, and none for the Type's other dates, which this Prompt does not ask for (spec B23).
 */
function startingValuesOf(type: TypeDefinition, prompt: PromptDefinition): RecordFormValues {
  const values = recordFormValuesOf(type, undefined);
  return {
    ...values,
    reminders: Object.fromEntries(
      Object.entries(values.reminders).map(([field, daysBefore]) => [
        field,
        field === prompt.keyDateField ? reminderFor(type, prompt, daysBefore) : '',
      ]),
    ),
  };
}

/** A subscription starts on a monthly cycle, so its suggested reminder already fits it. */
function reminderFor(type: TypeDefinition, prompt: PromptDefinition, daysBefore: string): string {
  const typeLead = type.defaultReminderRules.find(
    ({ keyDateField }) => keyDateField === prompt.keyDateField,
  )?.daysBefore;
  if (prompt.asksCycle !== true || typeLead === undefined || daysBefore === '') return daysBefore;
  return String(
    suggestedReminderLead({ typeLead, cycle: parseRecurrenceRule(SEGMENT_RULES.month) }),
  );
}

/** Which of the form's messages tells what is wrong with the name. */
function nameErrorOf(problem: string): 'tooLong' | 'nameRequired' {
  return problem === 'too_big' ? 'tooLong' : 'nameRequired';
}

function PromptForm({
  type,
  prompt,
  number,
  count,
  onDone,
}: PromptQuestionProps & { readonly type: TypeDefinition }) {
  const t = useTranslations('firstSession.prompt');
  const form = useTranslations('records.form');
  const words = useTranslations('firstSession.prompts');
  const wordsOf = (part: 'question' | 'hint') => words(`${prompt.id}.${part}`);
  const wording = useTypeWording();
  const save = useSavePromptRecord(type);
  const { today } = useWorkspaceToday();
  const [hasFailed, setHasFailed] = useState(false);
  const [hasUnmadeLinks, setHasUnmadeLinks] = useState(false);
  const [implausible, setImplausible] = useState<readonly ImplausibleDate[]>([]);
  const [confirmedLinks, setConfirmedLinks] = useState<readonly ConfirmedLink[]>([]);
  // Month is chosen to begin with: most subscriptions are charged monthly.
  const [cycle, setCycle] = useState<string>(SEGMENT_RULES.month);
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RecordFormValues, unknown, RecordFormOutput>({
    resolver: zodResolver(recordFormSchemaFor(type)),
    defaultValues: startingValuesOf(type, prompt),
  });

  /** A cycle needs an exact date to be counted from, so it is saved only with one. */
  function withCycle(values: RecordFormOutput): RecordFormOutput {
    const isExact =
      parseDateValue(String(values.fields[prompt.keyDateField] ?? ''))?.precision === 'exact';
    if (prompt.asksCycle !== true || !isExact) return values;
    return { ...values, recurrence: { rule: cycle, isAutoRenewing: true } };
  }

  /** The reminder fits the cycle: a few days before a monthly charge, the Type's own for a year. */
  function chooseCycle(rule: string): void {
    setCycle(rule);
    const typeLead = type.defaultReminderRules.find(
      ({ keyDateField }) => keyDateField === prompt.keyDateField,
    )?.daysBefore;
    if (typeLead === undefined || getValues(`reminders.${prompt.keyDateField}`) === '') return;
    setValue(
      `reminders.${prompt.keyDateField}`,
      String(suggestedReminderLead({ typeLead, cycle: parseRecurrenceRule(rule) })),
    );
  }

  async function saveWith(values: RecordFormOutput, isAcknowledged: boolean): Promise<void> {
    setHasFailed(false);
    const outcome = await save(withCycle(values), {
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
      today,
    });
    setImplausible(found);
    if (found.length === 0) await saveWith(values, false);
  }

  if (hasUnmadeLinks) {
    return (
      <FirstSessionCard>
        <StepEyebrow step={FIRST_SESSION_STEPS.questions} />
        <FocusedHeading className={SCREEN_TITLE_CLASS}>{wordsOf('question')}</FocusedHeading>
        <FormAlert>{t('unmadeLinks')}</FormAlert>
        <Button className="w-full" onClick={onDone}>
          {t('continue')}
        </Button>
      </FirstSessionCard>
    );
  }

  const dateLabel = wording.fieldLabel(type.key, prompt.keyDateField);
  return (
    <FirstSessionCard>
      <StepEyebrow step={FIRST_SESSION_STEPS.questions} />
      <div className="grid gap-3">
        <p className="text-muted-foreground text-secondary">{t('progress', { number, count })}</p>
        <FocusedHeading className={SCREEN_TITLE_CLASS}>{wordsOf('question')}</FocusedHeading>
        <p className="text-muted-foreground text-body">{wordsOf('hint')}</p>
      </div>
      <form noValidate onSubmit={(event) => void handleSubmit(submit)(event)} className="space-y-5">
        {hasFailed ? <FormAlert>{form('errors.saveFailed')}</FormAlert> : null}
        <FormField
          label={form('name')}
          autoComplete="off"
          error={errors.title ? form(`errors.${nameErrorOf(errors.title.type)}`) : undefined}
          {...register('title')}
        />
        {prompt.asksCycle === true ? (
          <div className="grid gap-2">
            <span aria-hidden="true" className="text-sm font-bold">
              {t('cycle.label')}
            </span>
            <SegmentedControl
              label={t('cycle.label')}
              value={cycle}
              onValueChange={chooseCycle}
              options={[
                { value: SEGMENT_RULES.month, label: t('cycle.month') },
                { value: SEGMENT_RULES.year, label: t('cycle.year') },
              ]}
            />
          </div>
        ) : null}
        <KeyDateAnswer
          control={control}
          keyDateField={prompt.keyDateField}
          label={dateLabel}
          error={errors.fields?.[prompt.keyDateField] ? form('errors.date') : undefined}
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
          <Button type="submit" className="max-sm:w-full" disabled={isSubmitting}>
            {isSubmitting ? form('saving') : t('save')}
          </Button>
          <Button
            variant="outline"
            className="max-sm:w-full"
            onClick={onDone}
            disabled={isSubmitting}
          >
            {t('skip')}
          </Button>
        </div>
      </form>
    </FirstSessionCard>
  );
}
