'use client';

import type { Capture, TypeDefinition } from '@omniva/schemas';
import { isoDayOf, parseDateValue } from '@omniva/domain-rules';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useTypeWording } from '@/components/records/use-type-wording';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { useFileSizeText } from '@/components/files/use-file-size-text';
import { FileTile } from '@/components/ui/file-tile';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useDayWording } from '@/components/ui/use-day-wording';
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
  const files = useTranslations('files');
  const sizeText = useFileSizeText();
  const format = useFormatter();
  const wording = useTypeWording();
  const selectId = useId();
  const errorId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const [typeKey, setTypeKey] = useState('');
  const [isKindMissing, setIsKindMissing] = useState(false);
  const { now, timeZone } = useWorkspaceToday();
  const days = useDayWording();
  const whenWords = useWhenWords(now, timeZone, { capitalise: false });
  const capturedAt = new Date(capture.capturedAt);
  const isForwarded = capture.email !== null;

  /** The day or month the Capture likely concerns, with its year: "1 Jan 2027", "Jan 2027". */
  function dateHintText(hint: string): string {
    const value = parseDateValue(hint);
    if (value?.precision === 'exact') return days.dated(isoDayOf(value.date));
    if (value?.precision === 'month') return days.monthAndYear(value.year, value.month);
    return hint;
  }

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
          {capture.files.map((file) => (
            <li key={file.id} className="min-w-0 flex-1 basis-56">
              <FileTile
                name={file.name}
                sizeText={sizeText(file.sizeBytes)}
                status={file.status}
                words={{
                  scanning: files('status.scanning'),
                  scannedSafe: files('status.scannedSafe'),
                  rejected: files('status.rejected'),
                }}
              />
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
            <span>{t('likelyDate', { date: dateHintText(capture.dateHint) })}</span>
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
