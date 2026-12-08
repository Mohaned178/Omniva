'use client';

import type { OverviewDecision } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useUpcomingWords } from '@/components/key-dates/upcoming-words';
import { usePriceHistory } from '@/components/recurring/recurring-queries';
import { buttonClassName } from '@/components/ui/button-styles';
import { Button } from '@/components/ui/button';
import { editRecordPath } from '@/lib/routes';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { AskMeOnDialog } from './ask-me-on-dialog';
import type { DecisionConfirmation } from './decision-types';
import { useDecisionAnswers } from './use-decision-answers';
import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from './use-workspace-today';

/** The teal card's own look: the one loud element of the page (frontend plan §2). */
export const DECISION_CARD_CLASS =
  'bg-primary text-primary-foreground border-outline shadow-card flex flex-col gap-2.5 rounded-[22px] border-2 p-5 md:gap-3 md:p-7';

const EYEBROW_CLASS = 'text-eyebrow font-extrabold uppercase';

/** White buttons on the teal card; on a phone the third answer is a plain link below the two. */
const ANSWER_CLASS = 'max-md:flex-1';
const PHONE_LINK_CLASS =
  "max-md:relative max-md:h-[18px] max-md:leading-[18px] max-md:after:absolute max-md:after:-inset-y-3.5 max-md:after:inset-x-0 max-md:after:content-[''] " +
  'max-md:basis-full max-md:justify-start max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:text-[length:var(--text-label)] max-md:font-bold max-md:text-primary-foreground max-md:underline max-md:shadow-none max-md:hover:translate-0 max-md:hover:bg-transparent max-md:hover:shadow-none';

/**
 * The one decision that needs the user (frontend plan, Q4), asked in the teal card with its
 * answers. A subscription is asked about before its date, never called overdue; money is
 * "expected"; and Omniva marks nothing cancelled or ended on its own.
 */
export function DecisionCard({
  decision,
  onStarted,
  onAnswered,
  onFailed,
}: {
  readonly decision: OverviewDecision;
  readonly onStarted: () => void;
  readonly onAnswered: (confirmation: DecisionConfirmation) => void;
  readonly onFailed: () => void;
}) {
  const t = useTranslations('overview.decision');
  const headingId = useId();
  const answers = useDecisionAnswers(decision, { onStarted, onAnswered, onFailed });
  const heading = useDecisionHeading(decision);
  return (
    <section aria-labelledby={headingId} data-slot="decision-card" className={DECISION_CARD_CLASS}>
      <p className={EYEBROW_CLASS}>{t('eyebrow')}</p>
      <h2
        id={headingId}
        className="font-display text-card-title md:text-[32px] md:leading-[1.06] md:tracking-[-0.03em]"
      >
        {heading}
      </h2>
      <p className="text-secondary md:text-body">
        <DecisionBody decision={decision} />
      </p>
      {answers.hasFailed ? (
        <p role="alert" className="font-bold">
          {t('failed')}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 md:gap-2.5 md:pt-2">
        <DecisionAnswers decision={decision} answers={answers} />
      </div>
    </section>
  );
}

/** The question the card asks, in the words of its kind. */
function useDecisionHeading(decision: OverviewDecision): string {
  const t = useTranslations('overview.decision');
  const upcomingWords = useUpcomingWords();
  const title = decision.recordTitle;
  switch (decision.kind) {
    case 'renewal':
      return t('renewal.title', { title, when: upcomingWords(decision.daysUntil, 'exact') });
    case 'ending':
      return t('ending.title', { title });
    case 'expired':
      return t('expired.title', { title });
    default: {
      const unknownKind: never = decision.kind;
      throw new Error(`Unknown decision kind: ${String(unknownKind)}`);
    }
  }
}

function DecisionBody({ decision }: { readonly decision: OverviewDecision }) {
  const t = useTranslations('overview.decision');
  const { today } = useWorkspaceToday();
  const dates = useDayWording(today);
  const money = useTidyMoneyFormat();
  const cycle = useTranslations('overview.decision.cycle');

  switch (decision.kind) {
    case 'renewal': {
      // A phone has the short month ("9 Dec"), wider screens the long one; CSS picks, not JS.
      const twin = (say: (date: string) => string): ReactNode => (
        <>
          <span className="md:hidden">{say(dates.short(decision.date))}</span>
          <span className="max-md:hidden">{say(dates.long(decision.date))}</span>
        </>
      );
      if (decision.amount === null) {
        return twin((date) => t('renewal.bodyNoAmount', { date }));
      }
      const amount = money(decision.amount.minorUnits, decision.amount.currency);
      const { cycle: repeat } = decision;
      const cost =
        repeat === null
          ? amount
          : t('renewal.cost', {
              amount,
              cycle:
                repeat.interval === 1
                  ? cycle('one', { frequency: repeat.frequency })
                  : cycle('many', { frequency: repeat.frequency, interval: repeat.interval }),
            });
      return (
        <>
          {twin((date) => t('renewal.bodyExpected', { cost, date }))}
          <PriceChange recordId={decision.recordId} />
        </>
      );
    }
    case 'ending':
      return <>{t('ending.body')}</>;
    case 'expired':
      return <>{t('expired.body', { date: dates.long(decision.date) })}</>;
    default: {
      const unknownKind: never = decision.kind;
      throw new Error(`Unknown decision kind: ${String(unknownKind)}`);
    }
  }
}

/** "Up 12% on a year ago", when the price history has a year-on-year move (idea C1). */
function PriceChange({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('overview.decision.renewal');
  const { data } = usePriceHistory(recordId);
  const percent = Math.round(data?.yearOnYear?.percent ?? 0);
  if (percent === 0) return null;
  return <> {percent > 0 ? t('priceUp', { percent }) : t('priceDown', { percent: -percent })}</>;
}

type Answers = ReturnType<typeof useDecisionAnswers>;

function DecisionAnswers({
  decision,
  answers,
}: {
  readonly decision: OverviewDecision;
  readonly answers: Answers;
}) {
  const t = useTranslations('overview.decision.answers');
  const { isBusy } = answers;
  switch (decision.kind) {
    case 'renewal':
      return (
        <>
          <AnswerButton onClick={() => void answers.keepRenewal()} isBusy={isBusy}>
            {t('keep')}
          </AnswerButton>
          <AnswerButton onClick={() => void answers.startCancelling()} isBusy={isBusy}>
            {t('cancel')}
          </AnswerButton>
          <AskMeOnDialog
            decision={decision}
            isBusy={isBusy}
            onChoose={(day) => void answers.askAgainOn(day)}
          >
            <Button variant="outline" disabled={isBusy} className={PHONE_LINK_CLASS}>
              {t('askMeOn')}
            </Button>
          </AskMeOnDialog>
        </>
      );
    case 'ending':
      return (
        <>
          <AnswerButton onClick={() => void answers.confirmEnded()} isBusy={isBusy}>
            {t('hasEnded')}
          </AnswerButton>
          <AnswerButton onClick={() => void answers.keepEnding()} isBusy={isBusy}>
            {t('keep')}
          </AnswerButton>
        </>
      );
    case 'expired':
      return (
        <Link
          href={editRecordPath(decision.recordId)}
          className={buttonClassName('outline', ANSWER_CLASS)}
        >
          {t('addNewDate')}
        </Link>
      );
    default: {
      const unknownKind: never = decision.kind;
      throw new Error(`Unknown decision kind: ${String(unknownKind)}`);
    }
  }
}

function AnswerButton({
  isBusy,
  onClick,
  children,
}: {
  readonly isBusy: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Button variant="outline" disabled={isBusy} onClick={onClick} className={cn(ANSWER_CLASS)}>
      {children}
    </Button>
  );
}
