'use client';

import type { Capture, CaptureSuggestion } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { LinkButton } from '@/components/ui/link-button';
import { useDecideSuggestion } from './capture-queries';

/**
 * What Omniva suggests about a Capture, each as a question the user answers (spec F75, F76):
 * nothing happens until they confirm, and a suggestion they set aside is gone.
 */
export function CaptureSuggestions({ capture }: { readonly capture: Capture }) {
  const t = useTranslations('inbox.suggestions');
  if (capture.suggestions.length === 0) return null;

  return (
    <ul aria-label={t('label')} className="grid gap-2.5">
      {capture.suggestions.map((suggestion) => (
        <Suggestion key={suggestion.id} captureId={capture.id} suggestion={suggestion} />
      ))}
    </ul>
  );
}

function Suggestion({
  captureId,
  suggestion,
}: {
  readonly captureId: string;
  readonly suggestion: CaptureSuggestion;
}) {
  const t = useTranslations('inbox.suggestions');
  const confirm = useDecideSuggestion('confirm');
  const dismiss = useDecideSuggestion('dismiss');
  const [isAskingToMerge, setIsAskingToMerge] = useState(false);
  const decide = { captureId, suggestionId: suggestion.id };
  const isBusy = confirm.isPending || dismiss.isPending;
  // Merging cannot be undone, so it is asked about first; the others are plain answers.
  const asksFirst = suggestion.kind === 'possible_duplicate';

  return (
    <li className="bg-primary-tint flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] px-4 py-3">
      <div className="grid min-w-0 flex-1 basis-60 gap-0.5">
        <p className="text-label text-primary-deep">
          {t(`${suggestion.kind}.question`, { record: suggestion.record?.title ?? '' })}
        </p>
        <p className="text-secondary text-muted-foreground">
          {t('why', { reason: suggestion.reason })}
        </p>
      </div>
      {asksFirst ? (
        <Dialog open={isAskingToMerge} onOpenChange={setIsAskingToMerge}>
          <DialogTrigger asChild>
            <Button variant="outline" disabled={isBusy}>
              {t(`${suggestion.kind}.confirm`)}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('merge.title')}</DialogTitle>
              <DialogDescription>{t('merge.description')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{t('merge.cancel')}</Button>
              </DialogClose>
              <Button
                disabled={isBusy}
                onClick={() => {
                  setIsAskingToMerge(false);
                  confirm.mutate(decide);
                }}
              >
                {t('merge.confirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <Button
          variant="outline"
          disabled={isBusy}
          onClick={() => {
            confirm.mutate(decide);
          }}
        >
          {t(`${suggestion.kind}.confirm`)}
        </Button>
      )}
      <LinkButton
        disabled={isBusy}
        onClick={() => {
          dismiss.mutate(decide);
        }}
      >
        {t('dismiss')}
      </LinkButton>
      {confirm.isError || dismiss.isError ? (
        <div className="basis-full">
          <FormAlert>{t('failed')}</FormAlert>
        </div>
      ) : null}
    </li>
  );
}
