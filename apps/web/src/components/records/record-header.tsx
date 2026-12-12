'use client';

import type { RecordView, TypeDefinition } from '@omniva/schemas';
import { Check } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { WARRANTY_END_FIELD } from '@/components/assets/item-warranty';
import { useWarranty } from '@/components/assets/assets-queries';
import { AreaTile } from '@/components/ui/area-mark';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { StatusPill } from '@/components/ui/status-pill';
import { areaInk } from '@/lib/modules';
import { editRecordPath, modulePath } from '@/lib/routes';
import { useTypeWording } from './use-type-wording';

const TITLE_CLASS = 'text-[30px] leading-[1.05] tracking-[-0.03em] md:text-[44px]';

export interface RecordHeaderProps {
  readonly record: RecordView;
  readonly type: TypeDefinition | undefined;
  /** The record is the user's own "Me" Person, which cannot be archived. */
  readonly isMe: boolean;
  readonly onToggleArchive: () => void;
  readonly isArchiving: boolean;
  readonly hasArchiveFailed: boolean;
  /** Says what the record is where its Type has more to say than the name and state (a Trip's destination). */
  readonly eyebrow?: string;
  /** Set under the title, in place of the pills, where the Type has a status and dates to give. */
  readonly summary?: ReactNode;
  /** Actions of the Type's own, before Archive. */
  readonly actions?: ReactNode;
}

/**
 * A record's head (Figma "Record header"): the area it is in as a path, its letter tile, what it
 * is and where it stands, its title, and Edit and Archive.
 */
export function RecordHeader({
  record,
  type,
  isMe,
  onToggleArchive,
  isArchiving,
  hasArchiveFailed,
  eyebrow,
  summary,
  actions,
}: RecordHeaderProps) {
  const t = useTranslations('records');
  const tPeople = useTranslations('people');
  const area = useTranslations('modulesShort')(record.homeModule);
  const wording = useTypeWording();
  const typeName = wording.typeName(record.typeKey);
  const state = record.lifecycleState === null ? null : t(`lifecycle.${record.lifecycleState}`);

  return (
    <div className="grid gap-3.5 lg:gap-7">
      <Breadcrumbs area={area} record={record} />
      <header
        data-slot="record-header"
        className="border-outline shadow-card flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[22px] border-2 p-5 md:p-7"
        style={{ background: areaInk(record.homeModule, 'tint') }}
      >
        <AreaTile
          module={record.homeModule}
          letter={record.title}
          tone="fill"
          className="shadow-row size-14 rounded-[14px] text-[32px] md:size-[72px] md:rounded-[18px] md:text-[44px]"
        />
        <div className="grid min-w-0 flex-1 basis-48 gap-2">
          <p
            className="text-eyebrow font-extrabold tracking-[0.1em] uppercase"
            style={{ color: areaInk(record.homeModule, 'deep') }}
          >
            {eyebrow ??
              (state === null ? typeName : t('page.typeAndState', { type: typeName, state }))}
          </p>
          <FocusedHeading className={TITLE_CLASS}>{record.title}</FocusedHeading>
          {summary !== undefined && !record.isArchived ? null : (
            <div className="flex flex-wrap items-center gap-2">
              {record.isArchived ? (
                <LifecyclePill state="archived">{t('page.archived')}</LifecyclePill>
              ) : null}
              {type?.block === 'item' ? <WarrantyPill record={record} type={type} /> : null}
            </div>
          )}
          {summary}
          {isMe ? <p className="text-muted-foreground text-body">{tPeople('meNote')}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink href={editRecordPath(record.id)} variant="outline" className="print:hidden">
            {t('page.edit')}
          </ButtonLink>
          {actions}
          {isMe ? null : (
            <Button variant="outline" onClick={onToggleArchive} disabled={isArchiving}>
              {record.isArchived ? t('page.unarchive') : t('page.archive')}
            </Button>
          )}
        </div>
      </header>
      {hasArchiveFailed ? <FormAlert>{t('page.actionFailed')}</FormAlert> : null}
    </div>
  );
}

/**
 * Where the record lives: its area, as a link back, then its title. A plain list, because the app
 * keeps one navigation landmark.
 */
function Breadcrumbs({ area, record }: { readonly area: string; readonly record: RecordView }) {
  const t = useTranslations('pageHeader');
  return (
    <ol aria-label={t('breadcrumbs')} className="text-label flex flex-wrap items-center gap-x-2">
      <li>
        <Link
          href={modulePath(record.homeModule)}
          className="text-primary-text hover:text-primary-deep underline underline-offset-2"
        >
          {area}
        </Link>
      </li>
      <li aria-hidden="true" className="text-muted-foreground">
        /
      </li>
      <li aria-current="page" className="text-muted-foreground min-w-0 break-words">
        {record.title}
      </li>
    </ol>
  );
}

/** Says the Item is under warranty, and until when; nothing for any other state. */
function WarrantyPill({
  record,
  type,
}: {
  readonly record: RecordView;
  readonly type: TypeDefinition;
}) {
  const t = useTranslations('assets.warranty');
  const format = useFormatter();
  const warranty = useWarranty(record.id);
  const hasWarrantyField = type.fields.some(({ key }) => key === WARRANTY_END_FIELD);
  if (!hasWarrantyField || warranty.data?.status !== 'under_warranty') return null;
  const until = format.dateTime(new Date(`${warranty.data.endsOn}T00:00:00Z`), {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <StatusPill tone="success" icon={Check}>
      {t('underUntil', { date: until })}
    </StatusPill>
  );
}
