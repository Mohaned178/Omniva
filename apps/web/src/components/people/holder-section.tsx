'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import {
  useLinkableRecords,
  useLinkChanges,
  useRecordLinks,
} from '@/components/links/link-queries';
import { QueryStatus } from '@/components/records/query-status';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { recordPath } from '@/lib/routes';

const PERSON_TYPE_KEY = 'person';
const NO_HOLDER = '';

/** Whose an Identity document is: the one Person it involves (GLOSSARY.md, Holder). */
export function HolderSection({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('people.holder');
  const headingId = useId();
  const selectId = useId();
  const links = useRecordLinks(recordId);
  const records = useLinkableRecords();
  const { add, remove } = useLinkChanges(recordId);

  if (links.data === undefined || records.data === undefined) {
    return <QueryStatus isError={links.isError || records.isError} />;
  }
  const people = records.data.filter(({ typeKey }) => typeKey === PERSON_TYPE_KEY);
  const holderLink = links.data.find(
    ({ relationship, direction, record }) =>
      relationship === 'involves' && direction === 'outgoing' && record.typeKey === PERSON_TYPE_KEY,
  );

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {holderLink ? (
        <Link href={recordPath(holderLink.record.id)} className="underline">
          {holderLink.record.title}
        </Link>
      ) : (
        <p className="text-muted-foreground">{t('none')}</p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor={selectId}>{t('choose')}</Label>
        <select
          id={selectId}
          value={holderLink?.record.id ?? NO_HOLDER}
          disabled={add.isPending || remove.isPending}
          onChange={(event) => {
            const personId = event.target.value;
            if (personId !== NO_HOLDER) {
              add.mutate({ relationship: 'involves', toRecordId: personId });
            } else if (holderLink) {
              remove.mutate(holderLink.id);
            }
          }}
          className="bg-background rounded-md border px-3 py-2 text-base"
        >
          <option value={NO_HOLDER}>{t('noOne')}</option>
          {people.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      {add.isError || remove.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
    </section>
  );
}
