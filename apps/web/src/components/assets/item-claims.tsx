'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck } from '@/components/icons';
import { RecordTitleSchema, type RecordView } from '@omniva/schemas';
import { CALENDAR_DAY } from './calendar-day';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useRecordLinks } from '@/components/links/link-queries';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RevealForm } from '@/components/ui/reveal-form';
import { SectionCard } from '@/components/ui/section-card';
import { recordPath } from '@/lib/routes';
import { useClaims, useTrackClaim, type TrackClaimBody } from './assets-queries';

const formSchema = z.object({
  title: RecordTitleSchema,
  referenceNumber: z.string().trim(),
  notes: z.string().trim(),
  followUpOn: z.string().regex(CALENDAR_DAY).or(z.literal('')),
});
type FormValues = z.infer<typeof formSchema>;

function requestOf({ title, referenceNumber, notes, followUpOn }: FormValues): TrackClaimBody {
  return {
    title,
    ...(referenceNumber !== '' && { referenceNumber }),
    ...(notes !== '' && { notes }),
    ...(followUpOn !== '' && { followUpOn }),
  };
}

/** The claims tracked for an Item, and a way to track one with its notes and follow-up date (spec H2 100). */
export function ItemClaims({ record }: { readonly record: RecordView }) {
  const t = useTranslations('assets.claims');
  const { dated: dayText } = useDayWording();
  const links = useRecordLinks(record.id);
  const claims = useClaims();
  const linkedIds = new Set((links.data ?? []).map((link) => link.record.id));
  const ofThisItem = (claims.data ?? []).filter(({ id }) => linkedIds.has(id));

  return (
    <SectionCard title={t('heading')} icon={ShieldCheck} description={t('intro')}>
      {ofThisItem.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="space-y-1">
          {ofThisItem.map(({ id, title, fields, lifecycleState }) => (
            <li key={id}>
              <Link href={recordPath(id)} className="underline">
                {title}
              </Link>
              {typeof fields.dueOn === 'string' ? (
                <span className="text-muted-foreground text-sm">
                  {' '}
                  · {t('followUp', { date: dayText(fields.dueOn) })}
                </span>
              ) : null}
              {lifecycleState === 'done' ? (
                <span className="text-muted-foreground text-sm"> · {t('done')}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <RevealForm openLabel={t('newHeading')}>
        {(close) => <TrackClaimForm recordId={record.id} onClose={close} />}
      </RevealForm>
    </SectionCard>
  );
}

function TrackClaimForm({
  recordId,
  onClose,
}: {
  readonly recordId: string;
  readonly onClose: () => void;
}) {
  const t = useTranslations('assets.claims');
  const tReveal = useTranslations('assets.reveal');
  const notesId = useId();
  const track = useTrackClaim(recordId);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { title: '', referenceNumber: '', notes: '', followUpOn: '' },
  });

  function submit(values: FormValues): void {
    track.mutate(requestOf(values), {
      onSuccess: () => {
        reset();
        onClose();
      },
    });
  }

  return (
    <form
      noValidate
      aria-label={t('newHeading')}
      onSubmit={(event) => void handleSubmit(submit)(event)}
      className="max-w-xl space-y-3"
    >
      <h3 className="text-lg font-semibold">{t('newHeading')}</h3>
      {track.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      <FormField
        label={t('title')}
        error={errors.title ? t('invalid') : undefined}
        {...register('title')}
      />
      <FormField label={t('reference')} autoComplete="off" {...register('referenceNumber')} />
      <div className="space-y-1.5">
        <Label htmlFor={notesId}>{t('notes')}</Label>
        <Textarea id={notesId} {...register('notes')} />
      </div>
      <FormField label={t('followUpOn')} type="date" {...register('followUpOn')} />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={track.isPending}>
          {track.isPending ? t('saving') : t('save')}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {tReveal('cancel')}
        </Button>
      </div>
    </form>
  );
}
