'use client';

import type { Capture, TypeDefinition } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { CAPTURE_PATH, newRecordFromCapturePath, recordPath } from '@/lib/routes';
import { CaptureSuggestions } from './capture-suggestions';
import { useInbox } from './capture-queries';

/** The Inbox (spec F69): what was captured and is not sorted yet; sorting makes a record. */
export function InboxPage() {
  const t = useTranslations('inbox');
  const inbox = useInbox();
  const types = useTypes();

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">{t('heading')}</h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      {inbox.data?.length === 0 ? null : <ButtonLink href={CAPTURE_PATH}>{t('add')}</ButtonLink>}
      {inbox.data === undefined || types.data === undefined ? (
        <QueryStatus isError={inbox.isError || types.isError} />
      ) : inbox.data.length === 0 ? (
        <EmptyState
          title={t('empty')}
          description={t('emptyBody')}
          action={<ButtonLink href={CAPTURE_PATH}>{t('add')}</ButtonLink>}
        />
      ) : (
        <ul aria-label={t('listLabel')} className="space-y-4">
          {inbox.data.map((capture) => (
            <CaptureCard key={capture.id} capture={capture} types={types.data} />
          ))}
        </ul>
      )}
    </section>
  );
}

function CaptureCard({
  capture,
  types,
}: {
  readonly capture: Capture;
  readonly types: readonly TypeDefinition[];
}) {
  const t = useTranslations('inbox');
  const format = useFormatter();
  const wording = useTypeWording();
  const selectId = useId();
  const [typeKey, setTypeKey] = useState('');

  return (
    <li className="space-y-3 rounded-md border p-4">
      {capture.text === null ? null : <p className="whitespace-pre-wrap">{capture.text}</p>}
      {capture.files.length > 0 ? (
        <ul aria-label={t('filesLabel')} className="space-y-1">
          {capture.files.map(({ id, name }) => (
            <li key={id}>{name}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-muted-foreground flex flex-wrap gap-x-4 text-sm">
        <span>
          {format.dateTime(new Date(capture.capturedAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </span>
        {capture.hintRecord === null ? null : (
          <span>
            {t('likelyRecord')}{' '}
            <Link href={recordPath(capture.hintRecord.id)} className="underline">
              {capture.hintRecord.title}
            </Link>
          </span>
        )}
        {capture.dateHint === null ? null : (
          <span>{t('likelyDate', { date: dateHintText(capture.dateHint, format) })}</span>
        )}
      </p>
      <CaptureSuggestions capture={capture} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={selectId}>{t('sortInto')}</Label>
          <select
            id={selectId}
            value={typeKey}
            onChange={(event) => {
              setTypeKey(event.target.value);
            }}
            className="bg-background rounded-md border px-3 py-2 text-base"
          >
            <option value="">{t('chooseType')}</option>
            {types.map(({ key }) => (
              <option key={key} value={key}>
                {wording.typeName(key)}
              </option>
            ))}
          </select>
        </div>
        {typeKey === '' ? null : (
          <ButtonLink href={newRecordFromCapturePath(typeKey, capture.id)}>{t('sort')}</ButtonLink>
        )}
      </div>
    </li>
  );
}

/** A day or a month as the user reads it. */
function dateHintText(dateHint: string, format: ReturnType<typeof useFormatter>): string {
  const [year = 0, month = 1, day] = dateHint.split('-').map(Number);
  return format.dateTime(new Date(Date.UTC(year, month - 1, day ?? 1)), {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    ...(day !== undefined && { day: 'numeric' }),
  });
}
