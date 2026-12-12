'use client';

import type { DocumentView, LifeModule, RecordView, TypeDefinition } from '@omniva/schemas';
import { Search } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { DocumentViews } from '@/components/documents/document-list';
import { useDocuments } from '@/components/documents/document-queries';
import { useOverview } from '@/components/overview/overview-queries';
import { ButtonLink } from '@/components/ui/button-link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { newRecordPath } from '@/lib/routes';
import { AreaHeader } from './area-header';
import { areaIconOf } from './area-icons';
import type { AreaRowFacts } from './area-row-facts';
import { AreaSummary } from './area-summary';
import { useModuleRecords, useTypes } from './record-queries';
import { matchingFilter, RecordRows, useAreaRows } from './record-rows';
import { useTypeWording } from './use-type-wording';

interface ModuleRecordListProps {
  readonly module: LifeModule;
  /** Where the other list lives: the archived records, or those in use. */
  readonly otherListPath: string;
  readonly archived: boolean;
}

/**
 * A module's list (Figma "Area"): its head with "New…", a summary, and the records whose home it
 * is, in use or archived, as rows sorted by next date. Documents are also found by smart views.
 */
export function ModuleRecordList(props: ModuleRecordListProps) {
  return props.module === 'documents' && !props.archived ? (
    <DocumentsArea {...props} />
  ) : (
    <AreaPage {...props} />
  );
}

/** Documents add smart views, which ask the documents' own list rather than the module's. */
function DocumentsArea(props: ModuleRecordListProps) {
  const [view, setView] = useState<DocumentView | undefined>(undefined);
  const documents = useDocuments(view);
  return (
    <AreaPage
      {...props}
      chips={<DocumentViews view={view} onChange={setView} />}
      listed={{ records: documents.data, isError: documents.isError }}
    />
  );
}

interface Listed {
  readonly records: readonly RecordView[] | undefined;
  readonly isError: boolean;
}

function AreaPage({
  module,
  otherListPath,
  archived,
  chips,
  listed,
}: ModuleRecordListProps & { readonly chips?: ReactNode; readonly listed?: Listed }) {
  const records = useModuleRecords(module, archived);
  const archivedRecords = useModuleRecords(module, true);
  const types = useTypes();
  const overview = useOverview();

  // A Type only Omniva makes records of, such as a disposal, is not one the user adds, and its
  // records are reached from the Item they are about, so the list stays the user's own.
  const madeByOmniva = new Set(
    (types.data ?? [])
      .filter(({ isMadeByOmniva }) => isMadeByOmniva === true)
      .map(({ key }) => key),
  );
  const ownRecords = (all: readonly RecordView[] | undefined) =>
    all?.filter(({ typeKey }) => !madeByOmniva.has(typeKey));
  const moduleTypes = (types.data ?? []).filter(
    ({ key, homeModule }) => homeModule === module && !madeByOmniva.has(key),
  );
  const moduleRecords = ownRecords(records.data);
  const shownRecords = ownRecords(listed === undefined ? records.data : listed.records);
  const archivedCount = ownRecords(archivedRecords.data)?.length;
  const moduleList = useAreaRows(moduleRecords, types.data);
  const shownList = useAreaRows(shownRecords, types.data);
  const hasLoaded =
    moduleRecords !== undefined && shownRecords !== undefined && types.data !== undefined;
  const isEmpty = moduleList.rows.length === 0 && shownList.rows.length === 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
      {archived ? (
        <ArchivedHeader module={module} />
      ) : (
        <AreaHeader
          module={module}
          count={moduleRecords?.length}
          archivedCount={archivedCount}
          types={moduleTypes}
          isTypesLoading={types.isPending}
          isTypesError={types.isError}
        />
      )}
      {archived || !hasLoaded ? null : (
        <AreaSummary
          module={module}
          rows={moduleList.rows}
          today={moduleList.today}
          decision={overview.data?.decision}
        />
      )}
      {!hasLoaded ? (
        <div className="bg-card border-outline shadow-card rounded-[22px] border-2 p-6">
          <QueryStatus
            isError={records.isError || types.isError || listed?.isError === true}
            shape="rows"
          />
        </div>
      ) : isEmpty ? (
        <EmptyList
          module={module}
          archived={archived}
          firstType={moduleTypes[0]}
          otherListPath={otherListPath}
        />
      ) : (
        <RowsCard
          module={module}
          archived={archived}
          rows={shownList.rows}
          today={shownList.today}
          chips={chips}
          otherListPath={otherListPath}
          archivedCount={archivedCount}
        />
      )}
      {isEmpty && hasLoaded ? (
        <OtherListLink
          module={module}
          archived={archived}
          href={otherListPath}
          archivedCount={archivedCount}
        />
      ) : null}
    </div>
  );
}

/** An archived list's head: quiet, with the way back. */
function ArchivedHeader({ module }: { readonly module: LifeModule }) {
  const t = useTranslations('records.list');
  const area = useTranslations('areaList');
  const name = useTranslations('modules')(module);
  return (
    <header data-slot="area-header" className="grid gap-2">
      <p className="text-primary-text text-eyebrow font-extrabold tracking-[0.1em] uppercase">
        {area('archivedEyebrow', { area: name })}
      </p>
      <FocusedHeading className="text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[30px] md:text-[44px] md:leading-[1.05]">
        {t('archivedHeading')}
      </FocusedHeading>
    </header>
  );
}

function EmptyList({
  module,
  archived,
  firstType,
  otherListPath,
}: {
  readonly module: LifeModule;
  readonly archived: boolean;
  readonly firstType: TypeDefinition | undefined;
  readonly otherListPath: string;
}) {
  const t = useTranslations('areaList');
  const list = useTranslations('records.list');
  const wording = useTypeWording();
  const name = useTranslations('modules')(module);
  const descriptions = useTranslations('areaList.emptyStates');
  if (archived) {
    return (
      <EmptyState
        title={t('emptyArchived')}
        description={t('emptyArchivedHint')}
        action={<ButtonLink href={otherListPath}>{list('showInUse', { module: name })}</ButtonLink>}
      />
    );
  }
  return (
    <EmptyState
      title={t('empty')}
      description={descriptions(module)}
      action={
        firstType === undefined ? null : (
          <ButtonLink href={newRecordPath(firstType.key)}>
            {wording.addType(firstType.key)}
          </ButtonLink>
        )
      }
    />
  );
}

function RowsCard({
  module,
  archived,
  rows,
  today,
  chips,
  otherListPath,
  archivedCount,
}: {
  readonly module: LifeModule;
  readonly archived: boolean;
  readonly rows: readonly AreaRowFacts[];
  readonly today: Parameters<typeof RecordRows>[0]['today'];
  readonly chips: ReactNode;
  readonly otherListPath: string;
  readonly archivedCount: number | undefined;
}) {
  const t = useTranslations('areaList');
  const words = useTranslations(`areaList.areas.${module}`);
  const shortName = useTranslations('modulesShort')(module);
  const [query, setQuery] = useState('');
  const filterId = useId();
  const matching = matchingFilter(rows, query);
  const filterLabel = archived ? t('filterLabelArchived') : words('filter');

  return (
    <SectionCard
      title={archived ? t('archivedCard', { area: shortName }) : words('all')}
      icon={areaIconOf(module)}
      action={<span className="underline underline-offset-2">{t('sortedBy')}</span>}
    >
      {chips}
      <div className="relative">
        <span
          aria-hidden="true"
          className="text-faint-foreground pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2"
        >
          <Search size={15} strokeWidth={1.8} />
        </span>
        <Input
          id={filterId}
          type="search"
          aria-label={filterLabel}
          placeholder={filterLabel}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          className="text-body h-[47px] ps-9"
        />
      </div>
      {matching.length === 0 && query.trim() !== '' ? (
        <p className="text-muted-foreground">{t('filterNoMatch', { query: query.trim() })}</p>
      ) : (
        <RecordRows rows={matching} module={module} today={today} />
      )}
      <OtherListLink
        module={module}
        archived={archived}
        href={otherListPath}
        archivedCount={archivedCount}
      />
    </SectionCard>
  );
}

/** "Show archived (2)" under a list in use; "Back to …" under the archived one. */
function OtherListLink({
  module,
  archived,
  href,
  archivedCount,
}: {
  readonly module: LifeModule;
  readonly archived: boolean;
  readonly href: string;
  readonly archivedCount: number | undefined;
}) {
  const t = useTranslations('areaList');
  const list = useTranslations('records.list');
  const name = useTranslations('modules')(module);
  const text = archived
    ? list('showInUse', { module: name })
    : archivedCount === undefined || archivedCount === 0
      ? list('showArchived')
      : t('showArchived', { count: archivedCount });
  return (
    <p>
      <Link
        href={href}
        className="text-primary-text text-label font-bold underline underline-offset-2"
      >
        {text}
      </Link>
    </p>
  );
}
