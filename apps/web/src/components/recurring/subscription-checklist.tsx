'use client';

import type { AddedFromChecklist, AddFromChecklistRequest } from '@omniva/schemas';
import { Wallet } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';
import { useAddFromChecklist, useChecklist } from './recurring-queries';

/** One service the user ticked, with the category it was offered under. */
type Pick = AddFromChecklistRequest['services'][number];

const isSamePick = (a: Pick, b: Pick) => a.categoryKey === b.categoryKey && a.name === b.name;

/**
 * "What are you paying for?" (Figma): names of common services to tick as chips, each added as a
 * subscription with no price (GLOSSARY.md, Checklist). Omniva says what it added and what the
 * user already had. The categories only group the names, so the chips run on as one list.
 */
export function SubscriptionChecklist() {
  const t = useTranslations('recurring.checklist');
  const checklist = useChecklist();
  const add = useAddFromChecklist();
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
    <SectionCard title={t('heading')} icon={Wallet} description={t('intro')}>
      {checklist.isError ? <FormAlert>{t('unavailable')}</FormAlert> : null}
      {/* Dozens of names: the list scrolls inside the card, so the card stays the height Figma draws. */}
      <ul className="-m-1 flex max-h-72 flex-wrap content-start gap-2 overflow-y-auto p-1">
        {(checklist.data?.categories ?? []).flatMap(({ key, services }) =>
          services.map((name) => (
            <ServiceChip
              key={`${key}/${name}`}
              name={name}
              isChecked={picked.some((pick) => isSamePick(pick, { categoryKey: key, name }))}
              onChange={(isChosen) => {
                toggle({ categoryKey: key, name }, isChosen);
              }}
            />
          )),
        )}
      </ul>
      <div>
        <Button onClick={addPicked} disabled={picked.length === 0 || add.isPending}>
          {add.isPending ? t('adding') : t('add')}
        </Button>
      </div>
      {add.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      {result === undefined ? null : <ChecklistResult result={result} />}
    </SectionCard>
  );
}

/** One name to tick: a bordered chip around a real checkbox, teal when ticked. */
function ServiceChip({
  name,
  isChecked,
  onChange,
}: {
  readonly name: string;
  readonly isChecked: boolean;
  readonly onChange: (isChosen: boolean) => void;
}) {
  return (
    <li>
      <label
        className={cn(
          'text-label flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border-2 px-3 py-2',
          isChecked
            ? 'bg-primary-tint text-primary-deep border-outline'
            : 'bg-card text-foreground border-border',
        )}
      >
        <input
          type="checkbox"
          checked={isChecked}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
          className="accent-primary size-4"
        />
        <span>{name}</span>
      </label>
    </li>
  );
}

/** What adding did: the subscriptions made, and the ones the user already had. */
function ChecklistResult({ result }: { readonly result: AddedFromChecklist }) {
  const t = useTranslations('recurring.checklist');
  const format = useFormatter();
  const names = (list: readonly string[]) => format.list([...list]);

  return (
    <div role="status" className="text-secondary grid gap-1">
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
