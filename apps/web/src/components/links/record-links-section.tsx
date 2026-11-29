'use client';

import { RelationshipSchema, type Relationship } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, type SyntheticEvent } from 'react';
import { QueryStatus } from '@/components/records/query-status';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { recordPath } from '@/lib/routes';
import { useLinkableRecords, useLinkChanges, useRecordLinks } from './link-queries';
import { useRelationshipWords } from './use-relationship-words';

const SELECT_CLASS = 'bg-background rounded-md border px-3 py-2 text-base';

interface RecordLinksSectionProps {
  readonly recordId: string;
  /** A link the user confirmed while creating the record could not be made. */
  readonly hasUnmadeLinks: boolean;
}

/** Every link of a record from its side, with a way to add one and to remove one (spec G79). */
export function RecordLinksSection({ recordId, hasUnmadeLinks }: RecordLinksSectionProps) {
  const t = useTranslations('links');
  const headingId = useId();
  const links = useRecordLinks(recordId);

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {hasUnmadeLinks ? <FormAlert>{t('unmade')}</FormAlert> : null}
      {links.data === undefined ? (
        <QueryStatus isError={links.isError} />
      ) : (
        <LinkList recordId={recordId} links={links.data} />
      )}
      <AddLinkForm recordId={recordId} />
    </section>
  );
}

function LinkList({
  recordId,
  links,
}: {
  readonly recordId: string;
  readonly links: NonNullable<ReturnType<typeof useRecordLinks>['data']>;
}) {
  const t = useTranslations('links');
  const wording = useTypeWording();
  const words = useRelationshipWords();
  const { remove } = useLinkChanges(recordId);

  if (links.length === 0) return <p className="text-muted-foreground">{t('empty')}</p>;
  return (
    <>
      <ul className="space-y-2">
        {links.map(({ id, relationship, direction, record }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-muted-foreground">{words(relationship, direction)}</span>
            <Link href={recordPath(record.id)} className="underline">
              {record.title}
            </Link>
            <span className="text-muted-foreground text-sm">
              {wording.typeName(record.typeKey)}
            </span>
            <Button
              variant="outline"
              aria-label={t('remove', { title: record.title })}
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(id);
              }}
            >
              {t('removeShort')}
            </Button>
          </li>
        ))}
      </ul>
      {remove.isError ? <FormAlert>{t('removeFailed')}</FormAlert> : null}
    </>
  );
}

/** Links this record to another one the user picks, by a Relationship they choose. */
function AddLinkForm({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('links.add');
  const wording = useTypeWording();
  const words = useRelationshipWords();
  const relationshipId = useId();
  const recordSelectId = useId();
  const records = useLinkableRecords();
  const { add } = useLinkChanges(recordId);
  const [relationship, setRelationship] = useState<Relationship>('related_to');
  const [toRecordId, setToRecordId] = useState('');
  const others = (records.data ?? []).filter(({ id }) => id !== recordId);

  function submit(event: SyntheticEvent): void {
    event.preventDefault();
    if (toRecordId === '') return;
    add.mutate(
      { relationship, toRecordId },
      {
        onSuccess: () => {
          setToRecordId('');
        },
      },
    );
  }

  if (records.data !== undefined && others.length === 0) {
    return <p className="text-muted-foreground">{t('noRecords')}</p>;
  }
  return (
    <form onSubmit={submit} aria-label={t('heading')} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor={relationshipId}>{t('relationship')}</Label>
        <select
          id={relationshipId}
          value={relationship}
          onChange={(event) => {
            setRelationship(RelationshipSchema.parse(event.target.value));
          }}
          className={SELECT_CLASS}
        >
          {RelationshipSchema.options.map((option) => (
            <option key={option} value={option}>
              {words(option, 'outgoing')}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={recordSelectId}>{t('record')}</Label>
        <select
          id={recordSelectId}
          value={toRecordId}
          onChange={(event) => {
            setToRecordId(event.target.value);
          }}
          className={SELECT_CLASS}
        >
          <option value="">{t('choose')}</option>
          {others.map(({ id, title, typeKey }) => (
            <option key={id} value={id}>
              {t('option', { title, type: wording.typeName(typeKey) })}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={toRecordId === '' || add.isPending}>
        {t('submit')}
      </Button>
      {add.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
    </form>
  );
}
