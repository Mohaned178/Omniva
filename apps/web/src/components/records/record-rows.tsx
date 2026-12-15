'use client';

import { foldedText } from '@omniva/domain-rules';
import type { LifeModule, RecordView, TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useCurrentSession } from '@/components/app/use-current-session';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { TASK_ROW_ROOM_CLASS, TaskDoneButton } from '@/components/tasks/task-done-button';
import { AreaRecordRow } from './area-record-row';
import { areaRowFactsOf, sortedByNextDate, type AreaRowFacts } from './area-row-facts';

/** The facts of each record's row, in the order a list shows them: by next date, Me first. */
export function useAreaRows(
  records: readonly RecordView[] | undefined,
  types: readonly TypeDefinition[] | undefined,
): {
  readonly rows: readonly AreaRowFacts[];
  readonly today: ReturnType<typeof useWorkspaceToday>['today'];
} {
  const { today } = useWorkspaceToday();
  const mePersonId = useCurrentSession().data?.personalWorkspace.mePersonId;
  const rows = sortedByNextDate(
    (records ?? []).map((record) =>
      areaRowFactsOf(
        record,
        types?.find(({ key }) => key === record.typeKey),
        today,
      ),
    ),
    mePersonId,
  );
  return { rows, today };
}

/** Rows whose title holds what was typed, ignoring case and accents. */
export function matchingFilter(
  rows: readonly AreaRowFacts[],
  query: string,
): readonly AreaRowFacts[] {
  const wanted = foldedText(query.trim());
  if (wanted === '') return rows;
  return rows.filter(({ record }) => foldedText(record.title).includes(wanted));
}

/** Records as a list of record rows, each a link to its page. */
export function RecordRows({
  rows,
  module,
  today,
}: {
  readonly rows: readonly AreaRowFacts[];
  readonly module: LifeModule;
  readonly today: ReturnType<typeof useWorkspaceToday>['today'];
}) {
  const t = useTranslations('areaList');
  const showsType = new Set(rows.map(({ record }) => record.typeKey)).size > 1;
  if (rows.length === 0) return <p className="text-muted-foreground">{t('empty')}</p>;
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {rows.map((facts) => (
        <RecordRowItem
          key={facts.record.id}
          facts={facts}
          module={module}
          today={today}
          showsType={showsType}
        />
      ))}
    </ul>
  );
}

/**
 * One row of the list. A Task's row carries its Mark done (or Reopen) button over its end, outside
 * the row's link, since the whole row is one link.
 */
function RecordRowItem({
  facts,
  module,
  today,
  showsType,
}: {
  readonly facts: AreaRowFacts;
  readonly module: LifeModule;
  readonly today: ReturnType<typeof useWorkspaceToday>['today'];
  readonly showsType: boolean;
}) {
  const { record, isTask } = facts;
  const hasButton =
    isTask && (record.lifecycleState === 'open' || record.lifecycleState === 'done');
  return (
    <li className={hasButton ? '@container relative' : undefined}>
      <AreaRecordRow
        facts={facts}
        module={module}
        today={today}
        showsType={showsType}
        {...(hasButton && { className: TASK_ROW_ROOM_CLASS })}
      />
      {hasButton ? <TaskDoneButton task={record} isOnRow /> : null}
    </li>
  );
}
