'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { QueryStatus } from '@/components/ui/query-status';
import { DecisionCard, DECISION_CARD_CLASS } from './decision-card';
import type { DecisionConfirmation } from './decision-types';
import { useOverview } from './overview-queries';
import type { OverviewDecision } from '@omniva/schemas';

/**
 * Where the decision card goes, under the greeting. It shows the one decision the Overview
 * offers, or nothing when there is none; and after an answer it says what happened, with Undo
 * where one exists. The confirmation lives here, outside the data, because answering removes
 * the decision from the Overview, and the card must not be swapped away mid-sentence.
 */
export function DecisionSlot() {
  const overview = useOverview();
  const [held, setHeld] = useState<OverviewDecision | null>(null);
  const [confirmation, setConfirmation] = useState<DecisionConfirmation | null>(null);

  if (overview.data === undefined) {
    return (
      <div className="bg-card border-outline shadow-card rounded-[22px] border-2 p-6">
        <QueryStatus isError={overview.isError} shape="card" />
      </div>
    );
  }
  if (confirmation !== null) {
    return (
      <DecisionConfirmationCard
        confirmation={confirmation}
        onDismiss={() => {
          setConfirmation(null);
        }}
      />
    );
  }
  // While an answer is being saved the card stays as it is, though the Overview is refreshing.
  const decision = held ?? overview.data.decision;
  if (decision === null) return null;
  return (
    <DecisionCard
      key={`${decision.kind}-${decision.recordId}-${decision.date}`}
      decision={decision}
      onStarted={() => {
        setHeld(decision);
      }}
      onAnswered={(answered) => {
        setConfirmation(answered);
        setHeld(null);
      }}
      onFailed={() => {
        setHeld(null);
      }}
    />
  );
}

function DecisionConfirmationCard({
  confirmation,
  onDismiss,
}: {
  readonly confirmation: DecisionConfirmation;
  readonly onDismiss: () => void;
}) {
  const t = useTranslations('overview.decision.confirmation');
  const headingId = useId();
  const [isUndoing, setIsUndoing] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const { undo } = confirmation;

  async function takeBack(): Promise<void> {
    if (undo === undefined) return;
    setIsUndoing(true);
    setHasFailed(false);
    try {
      await undo();
      onDismiss();
    } catch {
      setHasFailed(true);
      setIsUndoing(false);
    }
  }

  return (
    <section aria-labelledby={headingId} data-slot="decision-card" className={DECISION_CARD_CLASS}>
      <p className="text-eyebrow font-extrabold uppercase">{t('eyebrow')}</p>
      <div role="status">
        <h2 id={headingId} className="font-display text-card-title">
          {confirmation.message}
        </h2>
      </div>
      {hasFailed ? (
        <p role="alert" className="font-bold">
          {t('undoFailed')}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
        {undo === undefined ? null : (
          <Button
            variant="outline"
            disabled={isUndoing}
            className="max-md:flex-1"
            onClick={() => void takeBack()}
          >
            {t('undo')}
          </Button>
        )}
        <Button
          variant="outline"
          disabled={isUndoing}
          className="max-md:flex-1"
          onClick={onDismiss}
        >
          {t('okay')}
        </Button>
      </div>
    </section>
  );
}
