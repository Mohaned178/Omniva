'use client';

import type { Capture } from '@omniva/schemas';
import { Inbox } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useFileSizeText } from '@/components/files/use-file-size-text';
import { isoDayOf, parseDateValue } from '@omniva/domain-rules';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { useDayWording } from '@/components/ui/use-day-wording';
import { FileTile } from '@/components/ui/file-tile';
import { SectionCard } from '@/components/ui/section-card';

/**
 * The Capture being sorted, shown beside the form: its text and files, so nothing is retyped
 * (Figma has no frame for it; it takes the side card's look). Its files move onto the record
 * when the form is saved.
 */
export function CapturePanel({ capture }: { readonly capture: Capture }) {
  const t = useTranslations('records.form.capture');
  const inbox = useTranslations('inbox');
  const files = useTranslations('files');
  const sizeText = useFileSizeText();
  const { today } = useWorkspaceToday();
  const days = useDayWording(today);

  /** The day or month the Capture likely concerns, in the app's day wording ("28 Dec 2027"). */
  function dateHintText(hint: string): string {
    const value = parseDateValue(hint);
    if (value?.precision === 'exact') return days.short(isoDayOf(value.date));
    if (value?.precision === 'month') return days.monthAndYear(value.year, value.month);
    return hint;
  }

  return (
    <SectionCard title={t('title')} icon={Inbox} className="gap-3">
      {capture.email === null ? null : (
        <p className="text-secondary text-muted-foreground">
          {t('emailFrom', { sender: capture.email.sender })}
          <br />
          {t('emailSubject', { subject: capture.email.subject })}
        </p>
      )}
      {capture.text === null ? (
        capture.files.length === 0 ? (
          <p className="text-muted-foreground">{t('noText')}</p>
        ) : null
      ) : (
        <p className="text-body bg-paper-raised border-border rounded-md border-2 px-3.5 py-3 break-words whitespace-pre-wrap">
          {capture.text}
        </p>
      )}
      {capture.files.length === 0 ? null : (
        <ul aria-label={inbox('filesLabel')} className="grid gap-2">
          {capture.files.map((file) => (
            <li key={file.id}>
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
      )}
      {capture.hintRecord === null && capture.dateHint === null ? null : (
        <p className="text-secondary text-muted-foreground">
          {capture.hintRecord === null ? null : (
            <span className="block">
              {inbox('likelyRecord')} {capture.hintRecord.title}
            </span>
          )}
          {capture.dateHint === null ? null : (
            <span className="block">
              {inbox('likelyDate', { date: dateHintText(capture.dateHint) })}
            </span>
          )}
        </p>
      )}
    </SectionCard>
  );
}
