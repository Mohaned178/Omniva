'use client';

import type { AddedFromChecklist, AddFromChecklistRequest } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { useAddFromChecklist, useChecklist } from './recurring-queries';

/** One service the user ticked, with the category it was offered under. */
type Pick = AddFromChecklistRequest['services'][number];

const isSamePick = (a: Pick, b: Pick) => a.categoryKey === b.categoryKey && a.name === b.name;

/**
 * "What are you paying for?": names of common services to tick, each added as a subscription
 * with no price (GLOSSARY.md, Checklist). Omniva says what it added and what the user already had.
 */
export function SubscriptionChecklist() {
  const t = useTranslations('recurring.checklist');
  const headingId = useId();
  const checklist = useChecklist();
  const add = useAddFromChecklist();
  const [isOpen, setIsOpen] = useState(false);
  const [picked, setPicked] = useState<readonly Pick[]>([]);
  const [result, setResult] = useState<AddedFromChecklist | undefined>(undefined);

  function toggle(pick: Pick, isChosen: boolean): void {
    setPicked((current) =>
      isChosen ? [...current, pick] : current.filter((other) => !isSamePick(other, pick)),
    );
  }

  function addPicked(): void {
    add.mutate(
      { services: [...picked] },
      {
        onSuccess: (added) => {
          setResult(added);
          setPicked([]);
        },
      },
    );
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <p className="text-muted-foreground">{t('intro')}</p>
      <details
        open={isOpen}
        onToggle={(event) => {
          setIsOpen(event.currentTarget.open);
        }}
        className="space-y-4"
      >
        <summary className="cursor-pointer font-medium">{t('toggle')}</summary>
        {checklist.isError ? <FormAlert>{t('unavailable')}</FormAlert> : null}
        <div className="space-y-4 pt-3">
          {(checklist.data?.categories ?? []).map(({ key, services }) => (
            <ChecklistCategory
              key={key}
              categoryKey={key}
              services={services}
              picked={picked}
              onToggle={toggle}
            />
          ))}
          <Button onClick={addPicked} disabled={picked.length === 0 || add.isPending}>
            {add.isPending ? t('adding') : t('add')}
          </Button>
        </div>
      </details>
      {add.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      {result === undefined ? null : <ChecklistResult result={result} />}
    </section>
  );
}

function ChecklistCategory({
  categoryKey,
  services,
  picked,
  onToggle,
}: {
  readonly categoryKey: string;
  readonly services: readonly string[];
  readonly picked: readonly Pick[];
  readonly onToggle: (pick: Pick, isChosen: boolean) => void;
}) {
  const t = useTranslations('recurring.checklist.categories');
  // Category keys are data from the API, so a key without words shows as it is.
  const label = t.has(categoryKey as never) ? t(categoryKey as never) : categoryKey;

  return (
    <fieldset className="space-y-1">
      <legend className="font-medium">{label}</legend>
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {services.map((name) => (
          <li key={name}>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={picked.some((pick) => isSamePick(pick, { categoryKey, name }))}
                onChange={(event) => {
                  onToggle({ categoryKey, name }, event.target.checked);
                }}
              />
              <span>{name}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** What adding did: the subscriptions made, and the ones the user already had. */
function ChecklistResult({ result }: { readonly result: AddedFromChecklist }) {
  const t = useTranslations('recurring.checklist');
  const format = useFormatter();
  const names = (list: readonly string[]) => format.list([...list]);

  return (
    <div role="status" className="space-y-1">
      {result.added.length > 0 ? (
        <p>{t('added', { names: names(result.added.map(({ title }) => title)) })}</p>
      ) : null}
      {result.alreadyThere.length > 0 ? (
        <p>{t('alreadyThere', { names: names(result.alreadyThere) })}</p>
      ) : null}
      {result.added.length === 0 && result.alreadyThere.length === 0 ? (
        <p>{t('nothingAdded')}</p>
      ) : null}
    </div>
  );
}
