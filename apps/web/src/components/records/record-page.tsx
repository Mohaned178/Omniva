'use client';

import { parseDateValue } from '@omniva/domain-rules';
import {
  reminderRulesFor,
  type ChangedValue,
  type FieldDefinition,
  type FieldKind,
  type LifecycleState,
  type RecordView,
  type TypeDefinition,
} from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { useCurrentSession } from '@/components/app/use-current-session';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { RecordItem } from '@/components/assets/record-item';
import { RecordCosts } from '@/components/costs/record-costs';
import { RecordCoverage } from '@/components/cover/record-coverage';
import { useAmountText } from '@/components/costs/use-amount-text';
import { RecordFiles } from '@/components/files/record-files';
import { useKeyDateText, useKeyDateWords } from '@/components/key-dates/use-key-date-words';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FormAlert } from '@/components/ui/form-alert';
import { HolderSection } from '@/components/people/holder-section';
import { RecordLinksSection } from '@/components/links/record-links-section';
import { RecordRecurring } from '@/components/recurring/record-recurring';
import { RecordTrip } from '@/components/trips/record-trip';
import { api } from '@/lib/api';
import { editRecordPath } from '@/lib/routes';
import { QueryStatus } from '@/components/ui/query-status';
import { recordKeys, useRecord, useRecordHistory, useTypes } from './record-queries';
import { useTypeWording } from './use-type-wording';

interface RecordPageProps {
  readonly recordId: string;
  /** A link the user confirmed while creating the record could not be made. */
  readonly hasUnmadeLinks: boolean;
}

/** The Type whose page shows the trip checks. */
const TRIP_TYPE_KEY = 'trip';

/** A record's own page: what it is, where it stands, its details, links and history. */
export function RecordPage({ recordId, hasUnmadeLinks }: RecordPageProps) {
  const t = useTranslations('records');
  const record = useRecord(recordId);

  if (record.data === undefined) return <QueryStatus isError={record.isError} />;
  if (record.data === null) return <p role="alert">{t('notFound')}</p>;
  return <RecordPageContent record={record.data} hasUnmadeLinks={hasUnmadeLinks} />;
}

function RecordPageContent({
  record,
  hasUnmadeLinks,
}: {
  readonly record: RecordView;
  readonly hasUnmadeLinks: boolean;
}) {
  const t = useTranslations('records');
  const tPeople = useTranslations('people');
  const wording = useTypeWording();
  const archive = useArchiveToggle(record);
  const { data: session } = useCurrentSession();
  const isMe = record.id === session?.personalWorkspace.mePersonId;
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  const hasHolder = type?.hasHolder === true;
  const isItem = type?.block === 'item';
  const state = record.lifecycleState === null ? null : t(`lifecycle.${record.lifecycleState}`);
  const typeName = wording.typeName(record.typeKey);

  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">{record.title}</h1>
        <p className="text-muted-foreground flex flex-wrap items-center gap-2">
          <span>
            {state === null ? typeName : t('page.typeAndState', { type: typeName, state })}
          </span>
          {record.isArchived ? (
            <LifecyclePill state="archived">{t('page.archived')}</LifecyclePill>
          ) : null}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <ButtonLink href={editRecordPath(record.id)} variant="outline">
            {t('page.edit')}
          </ButtonLink>
          {isMe ? null : (
            <Button
              variant="outline"
              onClick={() => {
                archive.mutate();
              }}
              disabled={archive.isPending}
            >
              {record.isArchived ? t('page.unarchive') : t('page.archive')}
            </Button>
          )}
        </div>
        {isMe ? <p className="text-muted-foreground">{tPeople('meNote')}</p> : null}
        {archive.isError ? <FormAlert>{t('page.actionFailed')}</FormAlert> : null}
      </header>
      <RecordDetails record={record} />
      <RecordCosts recordId={record.id} />
      {record.typeKey === TRIP_TYPE_KEY ? <RecordTrip recordId={record.id} /> : null}
      <RecordCoverage recordId={record.id} />
      <RecordRecurring record={record} />
      {isItem ? <RecordItem record={record} /> : null}
      {hasHolder ? <HolderSection recordId={record.id} /> : null}
      <RecordLinksSection recordId={record.id} hasUnmadeLinks={hasUnmadeLinks} />
      <RecordFiles recordId={record.id} />
      <RecordHistoryList record={record} />
    </article>
  );
}

/** Archives the record, or brings it back, and refreshes everything that shows it. */
function useArchiveToggle(record: RecordView) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const params = { path: { workspaceId, recordId: record.id } };
      const { response } = record.isArchived
        ? await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/unarchive', { params })
        : await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', { params });
      if (!response.ok) throw new Error(`Archiving failed with ${String(response.status)}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}

function RecordDetails({ record }: { readonly record: RecordView }) {
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  const isKeyDate = (key: string): boolean => type?.keyDateFields.includes(key) ?? false;
  const filled = (type?.fields ?? []).filter(
    ({ key }) => record.fields[key] !== undefined && !isKeyDate(key),
  );

  return (
    <>
      <ImportantDates record={record} type={type} />
      <RecordFieldDetails record={record} filled={filled} />
    </>
  );
}

/** A record's Key dates, each said in plain words so a mistake shows at once (spec D46). */
function ImportantDates({
  record,
  type,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
}) {
  const t = useTranslations('keyDates.page');
  const wording = useTypeWording();
  const dateText = useKeyDateText();
  const words = useKeyDateWords();
  const given = (type?.keyDateFields ?? []).flatMap((key) => {
    const value = record.fields[key];
    return typeof value === 'string' ? [{ key, value }] : [];
  });
  if (given.length === 0) return null;

  return (
    <section aria-labelledby="record-important-dates" className="space-y-3">
      <h2 id="record-important-dates" className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        {given.map(({ key, value }) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{wording.fieldLabel(record.typeKey, key)}</dt>
            <dd>
              <span>{dateText(value)}</span>
              {parseDateValue(value)?.precision === 'missing' ? null : (
                <>
                  <span className="text-muted-foreground"> · {words(value)}</span>
                  <ReminderSummary record={record} field={key} />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** When the date's reminders come, so nothing happens behind the user's back (spec D47). */
function ReminderSummary({
  record,
  field,
}: {
  readonly record: RecordView;
  readonly field: string;
}) {
  const t = useTranslations('keyDates.reminder');
  const format = useFormatter();
  const lead = reminderRulesFor(record.reminderRules, field)
    .map(({ daysBefore }) => daysBefore)
    .sort((a, b) => b - a);
  return (
    <span className="text-muted-foreground block text-sm">
      {lead.length === 0
        ? t('none')
        : t('onRecord', {
            when: format.list(lead.map((days) => t('daysBefore', { count: days }))),
          })}
    </span>
  );
}

function RecordFieldDetails({
  record,
  filled,
}: {
  readonly record: RecordView;
  readonly filled: readonly FieldDefinition[];
}) {
  const t = useTranslations('records');
  const wording = useTypeWording();
  const formatValue = useFieldValueFormat();
  const amountText = useAmountText();
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);

  return (
    <section aria-labelledby="record-details" className="space-y-3">
      <h2 id="record-details" className="text-xl font-semibold">
        {t('page.details')}
      </h2>
      {filled.length === 0 ? (
        <p className="text-muted-foreground">{t('page.noDetails')}</p>
      ) : (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          {filled.map(({ key, kind }) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{wording.fieldLabel(record.typeKey, key)}</dt>
              <dd>
                {amountText(type, record.fields, key, record.fields[key] ?? '') ??
                  formatValue(kind, record.fields[key] ?? '')}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Shows a field's value in the user's locale. */
function useFieldValueFormat() {
  const format = useFormatter();
  const keyDateText = useKeyDateText();
  return (kind: FieldKind, value: string | number): string => {
    switch (kind) {
      case 'date':
        // A calendar date has no time zone (CODING_STANDARDS §6): read and shown as UTC, so
        // it is the same day everywhere.
        return format.dateTime(new Date(`${String(value)}T00:00:00Z`), {
          dateStyle: 'medium',
          timeZone: 'UTC',
        });
      case 'datetime':
        return keyDateText(String(value));
      case 'number':
        // Numbers such as a year read wrongly with thousands separators.
        return typeof value === 'number' ? format.number(value, { useGrouping: false }) : value;
      case 'text':
        return String(value);
      default: {
        const unknownKind: never = kind;
        return String(unknownKind);
      }
    }
  };
}

const FIELD_CHANGE_PREFIX = 'fields.';
const CUSTOM_FIELD_CHANGE_PREFIX = 'customFields.';

/** Names what a history entry changed and shows its values as the record page does. */
function useChangeWording(record: RecordView) {
  const t = useTranslations('records');
  const wording = useTypeWording();
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  const formatValue = useFieldValueFormat();
  const amountText = useAmountText();
  const dateText = useKeyDateText();

  function labelOf(field: string): string {
    if (field.startsWith(FIELD_CHANGE_PREFIX)) {
      return wording.fieldLabel(record.typeKey, field.slice(FIELD_CHANGE_PREFIX.length));
    }
    // A custom field is named by the label the user gave it.
    if (field.startsWith(CUSTOM_FIELD_CHANGE_PREFIX)) {
      return field.slice(CUSTOM_FIELD_CHANGE_PREFIX.length);
    }
    return t(`history.field.${field === 'tags' || field === 'title' ? field : 'lifecycleState'}`);
  }

  function fieldValueOf(key: string, value: string | number): string {
    if (type?.keyDateFields.includes(key) === true && typeof value === 'string') {
      return dateText(value);
    }
    const amount = amountText(type, record.fields, key, value);
    if (amount !== undefined) return amount;
    const kind = type?.fields.find((definition) => definition.key === key)?.kind;
    return kind === undefined ? String(value) : formatValue(kind, value);
  }

  function valueOf(field: string, value: ChangedValue): string {
    if (value === null) return t('history.nothing');
    if (Array.isArray(value)) return value.join(', ');
    if (field === 'lifecycleState') return t(`lifecycle.${value as LifecycleState}`);
    if (field.startsWith(FIELD_CHANGE_PREFIX)) {
      return fieldValueOf(field.slice(FIELD_CHANGE_PREFIX.length), value);
    }
    return String(value);
  }

  return { labelOf, valueOf };
}

function RecordHistoryList({ record }: { readonly record: RecordView }) {
  const t = useTranslations('records');
  const format = useFormatter();
  const { labelOf, valueOf } = useChangeWording(record);
  const headingId = useId();
  const { data: session } = useCurrentSession();
  const history = useRecordHistory(record.id);

  function actorOf(actorUserId: string | null): 'you' | 'omniva' | 'other' {
    if (actorUserId === null) return 'omniva';
    return actorUserId === session?.user.id ? 'you' : 'other';
  }

  return (
    <section className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('history.heading')}
      </h2>
      {history.data === undefined ? (
        <QueryStatus isError={history.isError} />
      ) : (
        <ul aria-labelledby={headingId} className="space-y-1">
          {history.data.map((entry) => (
            <li key={entry.id}>
              {t('history.entry', {
                action: entry.action,
                actor: actorOf(entry.actorUserId),
                time: format.dateTime(new Date(entry.occurredAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
              {entry.changes.map((change) => (
                // Not list items, so the history stays one item per change.
                <span key={change.field} className="text-muted-foreground ms-4 block text-sm">
                  {change.isWithheld === true
                    ? t('history.changeWithheld', { field: labelOf(change.field) })
                    : t('history.change', {
                        field: labelOf(change.field),
                        before: valueOf(change.field, change.before),
                        after: valueOf(change.field, change.after),
                      })}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
