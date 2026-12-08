'use client';

import { RelationshipSchema, type Relationship } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { Link2 } from 'lucide-react';
import { useId, useState, type ComponentProps, type SyntheticEvent } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { useRecord, useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { RecordRow } from '@/components/ui/record-row';
import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';
import { recordPath } from '@/lib/routes';
import { useLinkableRecords, useLinkChanges, useRecordLinks } from './link-queries';
import { useRelationshipWords } from './use-relationship-words';

const SELECT_CLASS = 'bg-background rounded-md border px-3 py-2 text-base';

interface RecordLinksSectionProps {
  readonly recordId: string;
  /** A link the user confirmed while creating the record could not be made. */
  readonly hasUnmadeLinks: boolean;
}

/** The id the Jump to chips lead to. */
export const CONNECTED_ID = 'record-connected';

/**
 * Everything linked to the record, in both directions, each said in words (Figma "Card:
 * Connected"), with a way to connect something and to remove a connection (spec G79).
 */
export function RecordLinksSection({ recordId, hasUnmadeLinks }: RecordLinksSectionProps) {
  const t = useTranslations('links');
  const wording = useTypeWording();
  const record = useRecord(recordId).data;
  const links = useRecordLinks(recordId);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const typeName = wording.typeName(record?.typeKey ?? '').toLocaleLowerCase();
  const hasLinks = links.data !== undefined && links.data.length > 0;

  return (
    <SectionCard
      id={CONNECTED_ID}
      title={t('heading')}
      icon={Link2}
      description={t('description', { type: typeName })}
      className="scroll-mt-6 gap-2.5"
    >
      {hasUnmadeLinks ? <FormAlert>{t('unmade')}</FormAlert> : null}
      {links.data === undefined ? (
        <QueryStatus isError={links.isError} />
      ) : (
        <LinkList
          recordId={recordId}
          links={links.data}
          typeName={typeName}
          isRemoving={isRemoving}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        <TextButton
          aria-expanded={isConnecting}
          onClick={() => {
            setIsConnecting(!isConnecting);
          }}
        >
          {t('connect')}
        </TextButton>
        {hasLinks ? (
          <TextButton
            aria-pressed={isRemoving}
            onClick={() => {
              setIsRemoving(!isRemoving);
            }}
          >
            {isRemoving ? t('removeDone') : t('removeMode')}
          </TextButton>
        ) : null}
      </div>
      {isConnecting ? <AddLinkForm recordId={recordId} /> : null}
    </SectionCard>
  );
}

/** A teal, underlined action in the card's foot ("Connect something"). */
function TextButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'text-primary-text text-label inline-flex min-h-11 items-center underline underline-offset-2',
        className,
      )}
      {...props}
    />
  );
}

function LinkList({
  recordId,
  links,
  typeName,
  isRemoving,
}: {
  readonly recordId: string;
  readonly links: NonNullable<ReturnType<typeof useRecordLinks>['data']>;
  /** What this record is, lower case: "vehicle". */
  readonly typeName: string;
  readonly isRemoving: boolean;
}) {
  const t = useTranslations('links');
  const wording = useTypeWording();
  const areas = useTranslations('modulesShort');
  const words = useRelationshipWords();
  const types = useTypes().data;
  const { remove } = useLinkChanges(recordId);

  if (links.length === 0) return <p className="text-muted-foreground">{t('empty')}</p>;
  return (
    <>
      <ul className="grid gap-2.5">
        {links.map(({ id, relationship, direction, record }) => {
          const module = types?.find(({ key }) => key === record.typeKey)?.homeModule ?? 'general';
          // What the other record is to this one, so it reads "insures this car".
          const theirWords = words(
            relationship,
            direction === 'outgoing' ? 'incoming' : 'outgoing',
          );
          return (
            <li key={id} className="grid gap-1.5">
              <RecordRow
                href={recordPath(record.id)}
                module={module}
                letter={record.title}
                title={record.title}
                secondLine={t('line', {
                  area: areas(module),
                  relationship: theirWords,
                  type: typeName,
                })}
              />
              {isRemoving ? (
                <Button
                  variant="outline"
                  className="justify-self-start"
                  aria-label={t('remove', { title: record.title })}
                  disabled={remove.isPending}
                  onClick={() => {
                    remove.mutate(id);
                  }}
                >
                  {t('removeShort')}
                </Button>
              ) : null}
            </li>
          );
        })}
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
