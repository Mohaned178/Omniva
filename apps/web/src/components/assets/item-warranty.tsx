'use client';

import type { RecordView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useKeyDateText } from '@/components/key-dates/use-key-date-words';
import { useTypes } from '@/components/records/record-queries';
import { useWarranty } from './assets-queries';

/** The field of an Item's Type that holds the day its warranty ends. */
const WARRANTY_END_FIELD = 'warrantyExpiresOn';

/** Whether the Item is under warranty today, said as a user would (spec H2 94). */
export function ItemWarranty({ record }: { readonly record: RecordView }) {
  const t = useTranslations('assets.warranty');
  const dateText = useKeyDateText();
  const headingId = useId();
  const hasWarrantyField =
    useTypes()
      .data?.find(({ key }) => key === record.typeKey)
      ?.fields.some(({ key }) => key === WARRANTY_END_FIELD) === true;
  const warranty = useWarranty(record.id);
  // A Type with no warranty date has nothing to say, unless the Item's warranty ended with it.
  if (warranty.data === undefined) {
    return warranty.isError ? <p role="alert">{t('loadFailed')}</p> : null;
  }
  if (!hasWarrantyField && warranty.data.status !== 'ended_with_item') return null;

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <p>
        {warranty.data.status === 'under_warranty'
          ? t('underUntil', { date: dateText(warranty.data.endsOn) })
          : warranty.data.status === 'past_warranty'
            ? t('endedOn', { date: dateText(warranty.data.endsOn) })
            : warranty.data.status === 'ended_with_item'
              ? t('endedWithItem')
              : t('notRecorded')}
      </p>
    </section>
  );
}
