'use client';

import type { CancellationStarted, RecordView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { recordPath } from '@/lib/routes';
import { useCancellationSteps } from './cancellation-queries';
import { HOW_TO_CANCEL_FIELD } from './how-to-cancel';

/**
 * Cancelling a commitment (GLOSSARY.md, Cancellation). Starting makes a Task and marks the
 * record ending; Omniva marks it ended only after the user says it has (CODING_STANDARDS §7),
 * and the user can keep it instead. Nothing here assumes the cancellation went through.
 */
export function RecordCancellation({ record }: { readonly record: RecordView }) {
  const t = useTranslations('recurring.cancel');
  const headingId = useId();
  const steps = useCancellationSteps(record.id);
  const [started, setStarted] = useState<CancellationStarted | undefined>(undefined);
  const isFailing = steps.start.isError || steps.confirm.isError || steps.withdraw.isError;
  const isBusy = steps.start.isPending || steps.confirm.isPending || steps.withdraw.isPending;
  const { lifecycleState } = record;
  if (lifecycleState === null) return null;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {isFailing ? <FormAlert>{t('failed')}</FormAlert> : null}
      {lifecycleState === 'ended' ? <p>{t('ended')}</p> : null}
      {lifecycleState === 'ending' ? (
        <>
          <HowToCancel record={record} started={started} />
          <p>{t('endingNote')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={isBusy}
              onClick={() => {
                steps.confirm.mutate(undefined, {
                  onSuccess: () => {
                    setStarted(undefined);
                  },
                });
              }}
            >
              {t('confirm')}
            </Button>
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                steps.withdraw.mutate(undefined, {
                  onSuccess: () => {
                    setStarted(undefined);
                  },
                });
              }}
            >
              {t('withdraw')}
            </Button>
          </div>
        </>
      ) : null}
      {lifecycleState === 'active' || lifecycleState === 'expired' ? (
        <>
          <p className="text-muted-foreground">{t('intro')}</p>
          <Button
            disabled={isBusy}
            onClick={() => {
              steps.start.mutate(undefined, { onSuccess: setStarted });
            }}
          >
            {steps.start.isPending ? t('starting') : t('start')}
          </Button>
        </>
      ) : null}
    </section>
  );
}

/** How to cancel from the user's own notes, and the Task made to do it when it was just made. */
function HowToCancel({
  record,
  started,
}: {
  readonly record: RecordView;
  readonly started: CancellationStarted | undefined;
}) {
  const t = useTranslations('recurring.cancel');
  const notes = record.fields[HOW_TO_CANCEL_FIELD];
  const howTo =
    started === undefined ? (typeof notes === 'string' ? notes : null) : started.howToCancel;

  return (
    <div className="space-y-2">
      {howTo === null ? (
        <p>{t('noNotes')}</p>
      ) : (
        <p>
          <span className="font-medium">{t('howTo')}: </span>
          {howTo}
        </p>
      )}
      {started === undefined ? null : (
        <p>
          <Link href={recordPath(started.task.id)} className="underline">
            {t('task')}
          </Link>
        </p>
      )}
    </div>
  );
}
