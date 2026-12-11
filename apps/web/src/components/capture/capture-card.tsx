'use client';

import type { Capture, TypeDefinition } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useTypeWording } from '@/components/records/use-type-wording';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWhenWords } from '@/components/ui/use-when-words';
import { cn } from '@/lib/utils';
import { newRecordFromCapturePath, recordPath } from '@/lib/routes';
import { CaptureSuggestions } from './capture-suggestions';

/** One Capture waiting in the Inbox: what it holds, what Omniva suggests, and where to sort it. */
export function CaptureCard({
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
  const errorId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const [typeKey, setTypeKey] = useState('');
  const [isKindMissing, setIsKindMissing] = useState(false);
  const { now, timeZone } = useWorkspaceToday();
  const whenWords = useWhenWords(now, timeZone, { capitalise: false });
  const capturedAt = new Date(capture.capturedAt);
  const isForwarded = capture.email !== null;

  return (
    <li className="bg-card border-outline shadow-card grid gap-3.5 rounded-[22px] border-2 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            'text-xs inline-flex h-6 items-center rounded-full px-2.5 font-bold',
            isForwarded ? 'text-(--area-travel-deep) bg-card' : 'bg-muted text-muted-foreground',
          )}
        >
          {isForwarded ? t('tagEmail') : t('tagHere')}
        </span>
        <time
          dateTime={capture.capturedAt}
          title={format.dateTime(capturedAt, { dateStyle: 'medium', timeStyle: 'short', timeZone })}
          className="text-secondary text-faint-foreground"
        >
          {whenWords(capture.capturedAt)}
        </time>
      </div>
      {capture.text === null ? null : (
        <p className="font-display text-[19px] leading-snug font-extrabold whitespace-pre-wrap">
          {capture.text}
        </p>
      )}
      {capture.files.length > 0 ? (
        <ul aria-label={t('filesLabel')} className="flex flex-wrap gap-2.5">
          {capture.files.map(({ id, name }) => (
            <li
              key={id}
              className="bg-paper-raised border-border flex min-h-12 items-center gap-2 rounded-[10px] border-2 px-2.5 py-2"
            >
              <span
                aria-hidden="true"
                className="border-outline bg-muted h-7 w-[22px] shrink-0 rounded-[4px] border"
              />
              <span className="text-secondary break-all">{name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {capture.hintRecord === null && capture.dateHint === null ? null : (
        <p className="text-secondary text-muted-foreground flex flex-wrap gap-x-4">
          {capture.hintRecord === null ? null : (
            <span>
              {t('likelyRecord')}{' '}
              <Link
                href={recordPath(capture.hintRecord.id)}
                className="text-primary-text underline underline-offset-2"
              >
                {capture.hintRecord.title}
              </Link>
            </span>
          )}
          {capture.dateHint === null ? null : (
            <span>{t('likelyDate', { date: dateHintText(capture.dateHint, format) })}</span>
          )}
        </p>
      )}
      <CaptureSuggestions capture={capture} />
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Label htmlFor={selectId} className="text-label">
            {t('sortInto')}
          </Label>
          <Select
            ref={selectRef}
            id={selectId}
            value={typeKey}
            aria-invalid={isKindMissing}
            aria-describedby={isKindMissing ? errorId : undefined}
            onChange={(event) => {
              setTypeKey(event.target.value);
              setIsKindMissing(false);
            }}
            className="w-full sm:w-70"
          >
            <option value="">{t('chooseType')}</option>
            {types.map(({ key }) => (
              <option key={key} value={key}>
                {wording.typeName(key)}
              </option>
            ))}
          </Select>
          {typeKey === '' ? (
            <Button
              onClick={() => {
                setIsKindMissing(true);
                selectRef.current?.focus();
              }}
            >
              {t('sort')}
            </Button>
          ) : (
            <ButtonLink href={newRecordFromCapturePath(typeKey, capture.id)}>
              {t('sort')}
            </ButtonLink>
          )}
        </div>
        {isKindMissing ? (
          <p id={errorId} role="alert" className="text-secondary text-destructive font-bold">
            {t('chooseTypeFirst')}
          </p>
        ) : null}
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
