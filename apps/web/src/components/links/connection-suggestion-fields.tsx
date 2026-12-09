'use client';

import type { ConnectionSuggestion } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useTypeWording } from '@/components/records/use-type-wording';
import { SectionCard } from '@/components/ui/section-card';
import { useConnectionSuggestions } from './link-queries';
import { useRelationshipWords } from './use-relationship-words';

/** One link the user chose to make: which end the new record is, and the record at the other. */
export interface ConfirmedLink {
  readonly key: string;
  readonly relationship: ConnectionSuggestion['relationship'];
  readonly newRecordIs: ConnectionSuggestion['newRecordIs'];
  readonly candidateId: string;
}

export function confirmedLinkOf(
  suggestion: ConnectionSuggestion,
  candidateId: string,
): ConfirmedLink {
  return {
    key: `${suggestion.ruleId}:${candidateId}`,
    relationship: suggestion.relationship,
    newRecordIs: suggestion.newRecordIs,
    candidateId,
  };
}

interface ConnectionSuggestionFieldsProps {
  /** The Type of the record being created. */
  readonly typeKey: string;
  readonly confirmed: readonly ConfirmedLink[];
  readonly onChange: (confirmed: readonly ConfirmedLink[]) => void;
  /** Draws the questions as a card of their own, as the record form does. */
  readonly isCard?: boolean;
}

/**
 * The questions Omniva asks while a record is created: which records already there it might
 * link to. Nothing is ticked for the user and nothing is linked until they save with it ticked
 * (spec G80), and each question says why it is asked (spec G84). Nothing shows when no rule fits.
 */
export function ConnectionSuggestionFields({
  typeKey,
  confirmed,
  onChange,
  isCard = false,
}: ConnectionSuggestionFieldsProps) {
  const t = useTranslations('links.suggestions');
  const suggestions = useConnectionSuggestions(typeKey).data ?? [];
  if (suggestions.length === 0) return null;

  const questions = suggestions.map((suggestion) => (
    <SuggestionQuestion
      key={suggestion.ruleId}
      suggestion={suggestion}
      confirmed={confirmed}
      onChange={onChange}
    />
  ));
  if (isCard) {
    return (
      <SectionCard title={t('heading')} description={t('hint')} className="gap-4">
        {questions}
      </SectionCard>
    );
  }

  return (
    <section aria-labelledby="connection-suggestions-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="connection-suggestions-heading" className="text-xl font-semibold">
          {t('heading')}
        </h2>
        <p className="text-muted-foreground text-sm">{t('hint')}</p>
      </div>
      {questions}
    </section>
  );
}

function SuggestionQuestion({
  suggestion,
  confirmed,
  onChange,
}: Omit<ConnectionSuggestionFieldsProps, 'typeKey' | 'isCard'> & {
  readonly suggestion: ConnectionSuggestion;
}) {
  const t = useTranslations('links.suggestions');
  const wording = useTypeWording();
  const words = useRelationshipWords();
  // Rule ids are data from the API, so a rule without its own words falls back to a general one.
  const hasWords = t.has(`rules.${suggestion.ruleId}.question` as never);
  const question = hasWords
    ? t(`rules.${suggestion.ruleId}.question` as never)
    : t('generic.question');
  const reason = hasWords ? t(`rules.${suggestion.ruleId}.reason` as never) : t('generic.reason');
  // Said of the record already there: a new policy that covers it makes it "covered by" the policy.
  const relationshipWords = words(
    suggestion.relationship,
    suggestion.newRecordIs === 'from' ? 'incoming' : 'outgoing',
  );

  function toggle(candidateId: string, isChosen: boolean): void {
    const { key } = confirmedLinkOf(suggestion, candidateId);
    onChange(
      isChosen
        ? [...confirmed, confirmedLinkOf(suggestion, candidateId)]
        : confirmed.filter((link) => link.key !== key),
    );
  }

  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">{question}</legend>
      <p className="text-muted-foreground text-sm">{t('why', { reason })}</p>
      <ul className="space-y-1">
        {suggestion.candidates.map(({ id, title, typeKey }) => (
          <li key={id}>
            <label className="flex flex-wrap items-center gap-2">
              <input
                type="checkbox"
                checked={confirmed.some(({ key }) => key === confirmedLinkOf(suggestion, id).key)}
                onChange={(event) => {
                  toggle(id, event.target.checked);
                }}
              />
              <span>{title}</span>
              <span className="text-muted-foreground text-sm">
                {t('candidate', {
                  type: wording.typeName(typeKey),
                  relationship: relationshipWords,
                })}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
