'use client';

import {
  RelationshipSchema,
  type LifeModule,
  type LinkView,
  type Relationship,
} from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { Link2 } from '@/components/icons';
import { useId, useState, type SyntheticEvent } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { useRecord, useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { LinkButton } from '@/components/ui/link-button';
import { RecordRow } from '@/components/ui/record-row';
import { SectionCard } from '@/components/ui/section-card';
import { useTaskSteps } from '@/components/tasks/task-queries';
import { useDayWording } from '@/components/ui/use-day-wording';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { recordPath } from '@/lib/routes';
import { useLinkableRecords, useLinkChanges, useRecordLinks } from './link-queries';
import { useRelationshipWords } from './use-relationship-words';

/** The Type of a Task, which can be marked done where it is listed. */
const TASK_TYPE_KEY = 'task';

/**
 * Room for an open Task row's Mark done button, so the text never runs under it. In a narrow
 * row the button gets a line of its own under the text; once the row is wide enough for the
 * title and its second line in full, it sits at the row's end.
 */
const MARK_DONE_ROOM_CLASS = 'pb-16 @[620px]:pb-2 @[620px]:pe-32';
const MARK_DONE_PLACE_CLASS =
  'absolute bottom-3 start-[70px] @[620px]:start-auto @[620px]:end-2.5 @[620px]:top-1/2 @[620px]:bottom-auto @[620px]:-translate-y-1/2';

const SELECT_CLASS = 'bg-background rounded-md border px-3 py-2 text-base';

interface RecordLinksSectionProps {
  readonly recordId: string;
  /** A link the user confirmed while creating the record could not be made. */
  readonly hasUnmadeLinks: boolean;
  /** The record is a Trip: its card says who is travelling and has "Link a traveller". */
  readonly isTrip?: boolean;
  /** Links the page shows in a card of their own, which this one leaves out. */
  readonly isShownElsewhere?: (link: LinkView) => boolean;
}

/** The Type of a Person, whom a Trip involves. */
const PERSON_TYPE_KEY = 'person';

/** What the add form starts with: any record by "related to", or a Traveller by "involves". */
type Connecting = 'nothing' | 'anything' | 'traveller';

/** The id the Jump to chips lead to. */
export const CONNECTED_ID = 'record-connected';

/**
 * Everything linked to the record, in both directions, each said in words (Figma "Card:
 * Connected"), with a way to connect something and to remove a connection (spec G79).
 */
export function RecordLinksSection({
  recordId,
  hasUnmadeLinks,
  isTrip = false,
  isShownElsewhere,
}: RecordLinksSectionProps) {
  const t = useTranslations('links');
  const tTrip = useTranslations('trips.connected');
  const wording = useTypeWording();
  const record = useRecord(recordId).data;
  const allLinks = useRecordLinks(recordId);
  const links = {
    ...allLinks,
    data:
      allLinks.data === undefined || isShownElsewhere === undefined
        ? allLinks.data
        : allLinks.data.filter((link) => !isShownElsewhere(link)),
  };
  const [connecting, setConnecting] = useState<Connecting>('nothing');
  const [isRemoving, setIsRemoving] = useState(false);
  const typeName = wording.typeName(record?.typeKey ?? '').toLocaleLowerCase();
  const hasLinks = links.data !== undefined && links.data.length > 0;

  return (
    <SectionCard
      id={CONNECTED_ID}
      title={t('heading')}
      icon={Link2}
      description={isTrip ? tTrip('description') : t('description', { type: typeName })}
      className="scroll-mt-6 gap-2.5"
    >
      {hasUnmadeLinks ? <FormAlert>{t('unmade')}</FormAlert> : null}
      {links.data === undefined ? (
        <QueryStatus isError={links.isError} />
      ) : (
        <LinkList
          recordId={recordId}
          links={links.data}
          hasLinksShownElsewhere={(allLinks.data?.length ?? 0) > links.data.length}
          typeName={typeName}
          isRemoving={isRemoving}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {isTrip ? (
          <LinkButton
            aria-expanded={connecting === 'traveller'}
            onClick={() => {
              setConnecting(connecting === 'traveller' ? 'nothing' : 'traveller');
            }}
          >
            {tTrip('linkTraveller')}
          </LinkButton>
        ) : null}
        <LinkButton
          aria-expanded={connecting === 'anything'}
          onClick={() => {
            setConnecting(connecting === 'anything' ? 'nothing' : 'anything');
          }}
        >
          {t('connect')}
        </LinkButton>
        {hasLinks ? (
          <LinkButton
            aria-pressed={isRemoving}
            onClick={() => {
              setIsRemoving(!isRemoving);
            }}
          >
            {isRemoving ? t('removeDone') : t('removeMode')}
          </LinkButton>
        ) : null}
      </div>
      {connecting === 'nothing' ? null : (
        <AddLinkForm
          // A fresh form when the user switches between the two ways in.
          key={connecting}
          recordId={recordId}
          isForTraveller={connecting === 'traveller'}
        />
      )}
    </SectionCard>
  );
}

function LinkList({
  recordId,
  links,
  hasLinksShownElsewhere,
  typeName,
  isRemoving,
}: {
  readonly recordId: string;
  readonly links: NonNullable<ReturnType<typeof useRecordLinks>['data']>;
  /** Whether the page lists other links itself, so an empty list is not an empty record. */
  readonly hasLinksShownElsewhere: boolean;
  /** What this record is, lower case: "vehicle". */
  readonly typeName: string;
  readonly isRemoving: boolean;
}) {
  const t = useTranslations('links');
  const tTrip = useTranslations('trips.connected');
  const { remove } = useLinkChanges(recordId);

  if (links.length === 0) {
    return (
      <p className="text-muted-foreground">
        {hasLinksShownElsewhere ? tTrip('onlyBookings') : t('empty')}
      </p>
    );
  }
  return (
    <>
      <ul className="grid grid-cols-1 gap-2.5">
        {links.map((link) => {
          const Item = link.record.typeKey === TASK_TYPE_KEY ? TaskLinkItem : LinkItem;
          return (
            <Item
              key={link.id}
              link={link}
              typeName={typeName}
              isRemoving={isRemoving}
              onRemove={() => {
                remove.mutate(link.id);
              }}
              isRemovePending={remove.isPending}
            />
          );
        })}
      </ul>
      {remove.isError ? <FormAlert>{t('removeFailed')}</FormAlert> : null}
    </>
  );
}

interface LinkItemProps {
  readonly link: LinkView;
  /** What this record is, lower case: "vehicle". */
  readonly typeName: string;
  readonly isRemoving: boolean;
  readonly onRemove: () => void;
  readonly isRemovePending: boolean;
}

/** What the other record is to this one, in words: "insures this car". */
function useTheirWords(link: LinkView): string {
  const words = useRelationshipWords();
  return words(link.relationship, link.direction === 'outgoing' ? 'incoming' : 'outgoing');
}

function useAreaOf(typeKey: string): LifeModule {
  return useTypes().data?.find(({ key }) => key === typeKey)?.homeModule ?? 'general';
}

/** One linked record: a row that opens it, and Remove while the card is asked to remove. */
function LinkItem({ link, typeName, isRemoving, onRemove, isRemovePending }: LinkItemProps) {
  const t = useTranslations('links');
  const areas = useTranslations('modulesShort');
  const area = useAreaOf(link.record.typeKey);
  const theirWords = useTheirWords(link);
  return (
    <li className="grid grid-cols-1 gap-1.5">
      <RecordRow
        href={recordPath(link.record.id)}
        module={area}
        letter={link.record.title}
        title={link.record.title}
        secondLine={t('line', { area: areas(area), relationship: theirWords, type: typeName })}
      />
      <RemoveLink
        isShown={isRemoving}
        title={link.record.title}
        onRemove={onRemove}
        isPending={isRemovePending}
      />
    </li>
  );
}

/** A linked Task says it is a Task and when it is due, and an open one can be marked done here. */
function TaskLinkItem({ link, typeName, isRemoving, onRemove, isRemovePending }: LinkItemProps) {
  const t = useTranslations('links');
  const area = useAreaOf(link.record.typeKey);
  const theirWords = useTheirWords(link);
  const days = useDayWording();
  const task = useRecord(link.record.id).data;
  const { markDone, reopen } = useTaskSteps();
  const dueOn = task?.fields.dueOn;
  const isDone = task?.lifecycleState === 'done';
  const title = link.record.title;
  const line = isDone
    ? t('taskLineDone', { relationship: theirWords, type: typeName })
    : typeof dueOn === 'string'
      ? t('taskLine', { date: days.short(dueOn), relationship: theirWords, type: typeName })
      : t('taskLineUndated', { relationship: theirWords, type: typeName });

  function markIt(): void {
    // Awaited rather than given callbacks, as on the Overview: the row's state changes under it.
    void markDone.mutateAsync(link.record.id).then(
      () => {
        toast(t('markedDone', { title }), {
          onUndo: () => {
            reopen.mutate(link.record.id);
          },
        });
      },
      () => {
        toast(t('markDoneFailed'));
      },
    );
  }

  const isOpen = task?.lifecycleState === 'open';
  return (
    <li className="grid grid-cols-1 gap-1.5">
      {/* The button sits over the row's end but outside its link, since the whole row is one link. */}
      <div className="@container relative">
        <RecordRow
          href={recordPath(link.record.id)}
          module={area}
          letter={title}
          title={title}
          secondLine={line}
          isWrapping
          {...(isOpen && { className: MARK_DONE_ROOM_CLASS })}
        />
        {isOpen ? (
          <Button
            variant="outline"
            aria-label={t('markDoneLabel', { title })}
            disabled={markDone.isPending}
            onClick={markIt}
            className={cn(MARK_DONE_PLACE_CLASS, 'px-3.5 py-1.5')}
          >
            {t('markDone')}
          </Button>
        ) : null}
      </div>
      <RemoveLink
        isShown={isRemoving}
        title={title}
        onRemove={onRemove}
        isPending={isRemovePending}
      />
    </li>
  );
}

function RemoveLink({
  isShown,
  title,
  onRemove,
  isPending,
}: {
  readonly isShown: boolean;
  readonly title: string;
  readonly onRemove: () => void;
  readonly isPending: boolean;
}) {
  const t = useTranslations('links');
  if (!isShown) return null;
  return (
    <Button
      variant="outline"
      className="justify-self-start"
      aria-label={t('remove', { title })}
      disabled={isPending}
      onClick={onRemove}
    >
      {t('removeShort')}
    </Button>
  );
}

/** Links this record to another one the user picks, by a Relationship they choose. */
function AddLinkForm({
  recordId,
  isForTraveller,
}: {
  readonly recordId: string;
  /** Starts at "involves", offering the Persons: someone travelling on this Trip. */
  readonly isForTraveller: boolean;
}) {
  const t = useTranslations('links.add');
  const wording = useTypeWording();
  const words = useRelationshipWords();
  const relationshipId = useId();
  const recordSelectId = useId();
  const records = useLinkableRecords();
  const { add } = useLinkChanges(recordId);
  const [relationship, setRelationship] = useState<Relationship>(
    isForTraveller ? 'involves' : 'related_to',
  );
  const [toRecordId, setToRecordId] = useState('');
  const others = (records.data ?? []).filter(
    ({ id, typeKey }) => id !== recordId && (!isForTraveller || typeKey === PERSON_TYPE_KEY),
  );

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
