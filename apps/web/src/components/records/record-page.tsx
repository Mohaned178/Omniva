'use client';

import type { RecordView } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useCurrentSession } from '@/components/app/use-current-session';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { RecordItem } from '@/components/assets/record-item';
import { COSTS_ID, RecordCosts, useHasCosts } from '@/components/costs/record-costs';
import { RecordCoverage } from '@/components/cover/record-coverage';
import { FILES_ID, RecordFiles } from '@/components/files/record-files';
import { CONNECTED_ID, RecordLinksSection } from '@/components/links/record-links-section';
import { HolderSection } from '@/components/people/holder-section';
import { RecordRecurring } from '@/components/recurring/record-recurring';
import { TaskDoneButton } from '@/components/tasks/task-done-button';
import { TripBody } from '@/components/trips/trip-record-page';
import { TripHeader } from '@/components/trips/trip-header';
import { QueryStatus } from '@/components/ui/query-status';
import { api } from '@/lib/api';
import { DETAILS_ID, RecordDetails } from './record-details';
import { RecordHeader } from './record-header';
import { HISTORY_ID, RecordHistory } from './record-history';
import { IMPORTANT_DATES_ID, RecordImportantDates } from './record-important-dates';
import { RecordJumpLinks, type JumpSection } from './record-jump-links';
import { recordKeys, useRecord, useTypes } from './record-queries';

interface RecordPageProps {
  readonly recordId: string;
  /** A link the user confirmed while creating the record could not be made. */
  readonly hasUnmadeLinks: boolean;
}

/** The Type whose page is the trip's own (Figma "Trip option A"). */
const TRIP_TYPE_KEY = 'trip';

/** A record's own page: what it is, where it stands, its dates, details, costs, links and history. */
export function RecordPage({ recordId, hasUnmadeLinks }: RecordPageProps) {
  const t = useTranslations('records');
  const record = useRecord(recordId);

  if (record.data === undefined) return <QueryStatus isError={record.isError} />;
  if (record.data === null) return <p role="alert">{t('notFound')}</p>;
  return <RecordPageContent record={record.data} hasUnmadeLinks={hasUnmadeLinks} />;
}

function RecordPageContent({
  record,
  hasUnmadeLinks,
}: {
  readonly record: RecordView;
  readonly hasUnmadeLinks: boolean;
}) {
  const archive = useArchiveToggle(record);
  const { data: session } = useCurrentSession();
  const isMe = record.id === session?.personalWorkspace.mePersonId;
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  const hasHolder = type?.hasHolder === true;
  const isItem = type?.block === 'item';
  const isTask = type?.block === 'task';
  const jumpSections = useJumpSections(record, (type?.keyDateFields.length ?? 0) > 0);
  const isTrip = record.typeKey === TRIP_TYPE_KEY;
  const Header = isTrip ? TripHeader : RecordHeader;

  return (
    <article className="grid gap-6 lg:gap-7">
      <Header
        record={record}
        type={type}
        isMe={isMe}
        onToggleArchive={() => {
          archive.mutate();
        }}
        isArchiving={archive.isPending}
        hasArchiveFailed={archive.isError}
        {...(isTask && { actions: <TaskDoneButton task={record} /> })}
      />
      {isTrip ? (
        <TripBody record={record} type={type} hasUnmadeLinks={hasUnmadeLinks} />
      ) : (
        <>
          <RecordJumpLinks sections={jumpSections} />
          {/*
        Two columns from a wide screen. Below it the columns dissolve and the cards follow the
        phone's order (plan §4): dates, Connected, Files, then the rest. Each card sits in a slot
        that is hidden while the card has nothing to show, so no gap is left behind.
      */}
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
            <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
              <Slot order="first">
                <RecordImportantDates record={record} type={type} />
              </Slot>
              <Slot>
                <RecordDetails record={record} type={type} />
              </Slot>
              <Slot>
                <RecordCosts recordId={record.id} />
              </Slot>
              <Slot>
                <RecordRecurring record={record} />
              </Slot>
              <Slot>{isItem ? <RecordItem record={record} /> : null}</Slot>
              <Slot>
                <RecordHistory record={record} />
              </Slot>
            </div>
            <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
              <Slot order="second">
                <RecordLinksSection recordId={record.id} hasUnmadeLinks={hasUnmadeLinks} />
              </Slot>
              <Slot order="third">
                <RecordFiles recordId={record.id} />
              </Slot>
              <Slot>
                <RecordCoverage recordId={record.id} />
              </Slot>
              <Slot>{hasHolder ? <HolderSection recordId={record.id} /> : null}</Slot>
            </div>
          </div>
        </>
      )}
    </article>
  );
}

const SLOT_ORDER = {
  first: 'order-1',
  second: 'order-2',
  third: 'order-3',
  rest: 'order-4',
} as const;

/**
 * One card's place on the page. `order` puts it where the phone's stack wants it; from a wide
 * screen the columns keep the document order. Empty while its card renders nothing.
 */
function Slot({
  order = 'rest',
  children,
}: {
  readonly order?: keyof typeof SLOT_ORDER;
  readonly children: ReactNode;
}) {
  return (
    <div className={`${SLOT_ORDER[order]} grid gap-6 empty:hidden lg:order-none`}>{children}</div>
  );
}

/** The sections "Jump to" leads to: those the page shows, in the order of Figma's chips. */
function useJumpSections(record: RecordView, hasDates: boolean): readonly JumpSection[] {
  const t = useTranslations();
  const hasCosts = useHasCosts(record.id);
  const sections: readonly (JumpSection | false)[] = [
    hasDates && { id: IMPORTANT_DATES_ID, label: t('keyDates.page.heading') },
    { id: DETAILS_ID, label: t('records.page.details') },
    hasCosts && { id: COSTS_ID, label: t('costs.card.heading') },
    { id: CONNECTED_ID, label: t('links.heading') },
    { id: FILES_ID, label: t('files.heading') },
    { id: HISTORY_ID, label: t('records.history.heading') },
  ];
  return sections.filter((section): section is JumpSection => section !== false);
}

/** Archives the record, or brings it back, and refreshes everything that shows it. */
function useArchiveToggle(record: RecordView) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const params = { path: { workspaceId, recordId: record.id } };
      const { response } = record.isArchived
        ? await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/unarchive', { params })
        : await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', { params });
      if (!response.ok) throw new Error(`Archiving failed with ${String(response.status)}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
