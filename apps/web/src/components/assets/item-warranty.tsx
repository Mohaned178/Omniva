'use client';

import type { RecordView, WarrantyStatus } from '@omniva/schemas';
import { BadgeCheck } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useTypes } from '@/components/records/record-queries';
import { useRecordDateText } from '@/components/records/use-record-date-text';
import { useWarranty } from './assets-queries';
import { SectionCard } from '@/components/ui/section-card';

/** The field of an Item's Type that holds the day its warranty ends. */
export const WARRANTY_END_FIELD = 'warrantyExpiresOn';

/** Whether the Item is under warranty today, said as a user would (spec H2 94). */
export function ItemWarranty({ record }: { readonly record: RecordView }) {
  const t = useTranslations('assets.warranty');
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
    <SectionCard title={t('heading')} icon={BadgeCheck}>
      <p>
        <WarrantyLine status={warranty.data} />
      </p>
    </SectionCard>
  );
}

function WarrantyLine({ status }: { readonly status: WarrantyStatus }) {
  const t = useTranslations('assets.warranty');
  const dateText = useRecordDateText();
  switch (status.status) {
    case 'under_warranty':
      return t('underUntil', { date: dateText(status.endsOn) });
    case 'past_warranty':
      return t('endedOn', { date: dateText(status.endsOn) });
    case 'ended_with_item':
      return t('endedWithItem');
    case 'not_recorded':
      return t('notRecorded');
    default: {
      const unknownStatus: never = status;
      return String(unknownStatus);
    }
  }
}
