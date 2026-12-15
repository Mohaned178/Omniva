'use client';

import type { MissingKeyDateItem } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useMakeFindTask } from '@/components/key-dates/use-make-find-task';
import { useTypeWording } from '@/components/records/use-type-wording';
import { FormAlert } from '@/components/ui/form-alert';
import { LinkButton } from '@/components/ui/link-button';
import { editRecordPath, recordPath } from '@/lib/routes';
import { toast } from '@/lib/toast';
import { TEXT_ACTION_CLASS } from './coming-up-row';

/**
 * Dates the user marked missing, shown gently (spec D44): one line each, with a way to add the
 * date and a way to make a Task to find it, or, once there is one, a way to it. It sits at the foot of Coming up in a quiet panel.
 */
export function DatesToFind({ items }: { readonly items: readonly MissingKeyDateItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul
      data-slot="dates-to-find"
      className="bg-muted grid grid-cols-[minmax(0,1fr)] gap-1 rounded-[14px] px-4 py-3"
    >
      {items.map((item) => (
        <DateToFind key={`${item.recordId}-${item.fieldKey}`} item={item} />
      ))}
    </ul>
  );
}

function DateToFind({ item }: { readonly item: MissingKeyDateItem }) {
  const t = useTranslations('overview.datesToFind');
  const wording = useTypeWording();
  const textId = useId();
  const makeTask = useMakeFindTask();
  const field = wording.fieldLabel(item.typeKey, item.fieldKey);

  function makeFindTask(): void {
    // Awaited, not given callbacks, so the message is shown even if the list has refreshed.
    void makeTask
      .mutateAsync({ title: t('taskTitle', { title: item.recordTitle, field }), item })
      .then(
        ({ task, isNew }) => {
          // A Task made elsewhere a moment ago is pointed to, not made again.
          toast(t(isNew ? 'taskMade' : 'taskExists', { title: item.recordTitle }), {
            link: { label: t('openTask'), href: recordPath(task.id) },
          });
        },
        () => undefined,
      );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
      <p id={textId} className="text-body text-muted-foreground min-w-48 flex-1">
        {t('line', { title: item.recordTitle, field })}
      </p>
      <span className="flex flex-wrap items-center gap-x-3">
        <Link
          href={editRecordPath(item.recordId)}
          aria-describedby={textId}
          className={TEXT_ACTION_CLASS}
        >
          {t('add')}
        </Link>
        {item.findTaskId === undefined ? (
          <LinkButton
            aria-describedby={textId}
            disabled={makeTask.isPending}
            onClick={makeFindTask}
            className="px-1"
          >
            {t('makeTask')}
          </LinkButton>
        ) : (
          <Link
            href={recordPath(item.findTaskId)}
            aria-describedby={textId}
            className={TEXT_ACTION_CLASS}
          >
            {t('seeTask')}
          </Link>
        )}
      </span>
      {makeTask.isError ? <FormAlert>{t('taskFailed')}</FormAlert> : null}
    </li>
  );
}
