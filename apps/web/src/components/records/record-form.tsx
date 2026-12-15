'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  longestReminderLead,
  parseRecurrenceRule,
  suggestedReminderLead,
  type ImplausibleDate,
} from '@omniva/domain-rules';
import {
  implausibleDatesIn,
  type Capture,
  type RecordView,
  type TypeDefinition,
} from '@omniva/schemas';
import { List } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { ImplausibleDatesWarning } from '@/components/key-dates/implausible-dates-warning';
import {
  ConnectionSuggestionFields,
  type ConfirmedLink,
} from '@/components/links/connection-suggestion-fields';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FormAlert } from '@/components/ui/form-alert';
import { PageHeader, type Crumb } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { capturePrefillOf } from './capture-prefill';
import { CapturePanel } from './capture-panel';
import { FileDrop } from './file-drop';
import { CustomFieldsField, TagsField } from './form-extras';
import { formGroupsOf } from './form-groups';
import { BasicsSection, DatesSection } from './form-sections';
import { HurryCard, RecordPreviewCard } from './record-preview-card';
import {
  recordFormSchemaFor,
  recordFormValuesOf,
  type RecordFormOutput,
  type RecordFormValues,
} from './record-form-schema';
import { useSaveRecord } from './use-save-record';

/** The page title at Figma's 44px on desktop, smaller on a phone. */
const TITLE_CLASS =
  'text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[30px] md:text-[44px] md:leading-[1.05]';

/** The Plan a new record is to be part of, chosen by the user from the Plan's own page. */
export interface PartOf {
  readonly id: string;
  readonly title: string;
}

interface RecordFormProps {
  readonly type: TypeDefinition;
  readonly heading: string;
  /** The record being edited; a new record of the Type is created when there is none. */
  readonly record?: RecordView;
  /** The page's breadcrumbs, ending with the page itself. */
  readonly breadcrumbs: readonly Crumb[];
  /** Where Cancel goes. */
  readonly cancelPath: string;
  /** The Capture the new record sorts, which then leaves the Inbox; a new record only. */
  readonly capture?: Capture;
  /** The Plan the new record is part of, which the link is made to once it is saved; a new record only. */
  readonly partOf?: PartOf;
}

/**
 * Creates or edits a record of any Type (Figma "New record form"): the basics, the dates with
 * their reminders and the extras in cards, with a live preview beside them, or the Capture being
 * sorted.
 */
export function RecordForm({
  type,
  heading,
  record,
  breadcrumbs,
  cancelPath,
  capture,
  partOf,
}: RecordFormProps) {
  const t = useTranslations('records.form');
  const save = useSaveRecord(type, record, capture?.id);
  const { today } = useWorkspaceToday();
  const groups = formGroupsOf(type);
  const [hasFailed, setHasFailed] = useState(false);
  const [implausible, setImplausible] = useState<readonly ImplausibleDate[]>([]);
  // The links the user confirmed from Omniva's suggestions; a new record only.
  const [confirmedLinks, setConfirmedLinks] = useState<readonly ConfirmedLink[]>(
    partOf === undefined ? [] : [partOfLinkTo(partOf)],
  );
  const [files, setFiles] = useState<readonly File[]>([]);
  const methods = useForm<RecordFormValues, unknown, RecordFormOutput>({
    resolver: zodResolver(recordFormSchemaFor(type, record)),
    defaultValues: initialValuesOf(type, record, capture),
  });
  const { getValues, setValue, handleSubmit, formState } = methods;

  /** Warns about dates that look like typos, and saves only once the user confirms them. */
  async function submit(values: RecordFormOutput): Promise<void> {
    setHasFailed(false);
    const found = implausibleDatesIn({
      type,
      fields: values.fields,
      today,
      ...(record && { previousFields: record.fields }),
    });
    setImplausible(found);
    if (found.length > 0) return;
    setHasFailed(
      !(await save(values, { acknowledgeImplausibleDates: false, confirmedLinks, files })),
    );
  }

  async function saveAsGiven(values: RecordFormOutput): Promise<void> {
    setHasFailed(
      !(await save(values, { acknowledgeImplausibleDates: true, confirmedLinks, files })),
    );
  }

  /**
   * A reminder longer than the cycle would come before the previous renewal, so it becomes the
   * lead that fits, which the Type's own is shortened to (never silently none).
   */
  function fitReminderTo(rule: string): void {
    const field = type.recurringKeyDateField;
    const cycle = parseRecurrenceRule(rule);
    if (field === undefined || cycle === undefined) return;
    const lead = getValues(`reminders.${field}`);
    if (lead === '' || Number(lead) <= longestReminderLead(cycle)) return;
    const typeLead = type.defaultReminderRules.find(
      ({ keyDateField }) => keyDateField === field,
    )?.daysBefore;
    setValue(
      `reminders.${field}`,
      typeLead === undefined ? '' : String(suggestedReminderLead({ typeLead, cycle })),
    );
  }

  return (
    <FormProvider {...methods}>
      <div className="grid gap-7">
        <PageHeader
          title={heading}
          description={record ? t('editIntro') : t('intro')}
          breadcrumbs={breadcrumbs}
          titleClassName={TITLE_CLASS}
        />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form
            noValidate
            onSubmit={(event) => void handleSubmit(submit)(event)}
            className="grid gap-6 lg:col-start-1 lg:row-start-1"
          >
            {hasFailed ? <FormAlert>{t('errors.saveFailed')}</FormAlert> : null}
            {partOf === undefined ? null : (
              <p className="text-muted-foreground">{t('partOf', { plan: partOf.title })}</p>
            )}
            <BasicsSection type={type} groups={groups} onCycleChange={fitReminderTo} />
            {groups.dates.length === 0 ? null : (
              <DatesSection type={type} groups={groups} onCycleChange={fitReminderTo} />
            )}
            <SectionCard title={t('extras')} icon={List} className="gap-4">
              <TagsField />
              <CustomFieldsField />
              <FileDrop
                files={files}
                onAdd={(added) => {
                  setFiles((current) => [...current, ...added]);
                }}
                onRemove={(file) => {
                  setFiles((current) => current.filter((other) => other !== file));
                }}
                isDisabled={formState.isSubmitting}
              />
            </SectionCard>
            {record ? null : (
              <ConnectionSuggestionFields
                typeKey={type.key}
                confirmed={confirmedLinks}
                onChange={setConfirmedLinks}
                isCard
              />
            )}
            {implausible.length > 0 ? (
              <ImplausibleDatesWarning
                type={type}
                found={implausible}
                onSaveAsGiven={() => void handleSubmit(saveAsGiven)()}
              />
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={formState.isSubmitting}>
                {formState.isSubmitting ? t('saving') : t('save')}
              </Button>
              <ButtonLink href={cancelPath} variant="outline">
                {t('cancel')}
              </ButtonLink>
            </div>
          </form>
          {/* Beside the form on a desktop; on a phone the Capture comes first and the rest after. */}
          <div className="contents lg:col-start-2 lg:row-start-1 lg:grid lg:gap-6">
            {capture === undefined ? null : (
              <div className="max-lg:order-first">
                <CapturePanel capture={capture} />
              </div>
            )}
            <div className="grid gap-6 max-lg:order-last">
              <RecordPreviewCard type={type} />
              {capture === undefined ? <HurryCard /> : null}
            </div>
          </div>
        </div>
      </div>
    </FormProvider>
  );
}

/** The link the user asked for by adding the record from its Plan: it is part of the Plan. */
function partOfLinkTo({ id }: PartOf): ConfirmedLink {
  return { key: `part-of:${id}`, relationship: 'part_of', newRecordIs: 'from', candidateId: id };
}

/** A new record starts empty, or with what the Capture being sorted already says. */
function initialValuesOf(
  type: TypeDefinition,
  record: RecordView | undefined,
  capture: Capture | undefined,
): RecordFormValues {
  const values = recordFormValuesOf(type, record);
  if (record || capture === undefined) return values;
  const { title, fields } = capturePrefillOf(type, capture);
  return {
    ...values,
    ...(title !== undefined && { title }),
    fields: { ...values.fields, ...fields },
  };
}
