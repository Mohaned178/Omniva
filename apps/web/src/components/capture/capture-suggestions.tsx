'use client';

import type { Capture, CaptureSuggestion } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { FormAlert } from '@/components/ui/form-alert';
import { Button } from '@/components/ui/button';
import { useDecideSuggestion } from './capture-queries';

/**
 * What Omniva suggests about a Capture, each as a question the user answers (spec F75, F76):
 * nothing happens until they confirm, and a suggestion they set aside is gone.
 */
export function CaptureSuggestions({ capture }: { readonly capture: Capture }) {
  const t = useTranslations('inbox.suggestions');
  if (capture.suggestions.length === 0) return null;

  return (
    <ul aria-label={t('label')} className="space-y-2">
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
  const decide = { captureId, suggestionId: suggestion.id };
  const isBusy = confirm.isPending || dismiss.isPending;

  return (
    <li className="bg-muted/50 space-y-2 rounded-md p-3">
      <p className="font-medium">
        {t(`${suggestion.kind}.question`, { record: suggestion.record?.title ?? '' })}
      </p>
      <p className="text-muted-foreground text-sm">{t('why', { reason: suggestion.reason })}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={isBusy}
          onClick={() => {
            confirm.mutate(decide);
          }}
        >
          {t(`${suggestion.kind}.confirm`)}
        </Button>
        <Button
          variant="outline"
          disabled={isBusy}
          onClick={() => {
            dismiss.mutate(decide);
          }}
        >
          {t('dismiss')}
        </Button>
      </div>
      {confirm.isError || dismiss.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
    </li>
  );
}
