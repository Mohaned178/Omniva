'use client';

import type { RecordView } from '@omniva/schemas';
import { useTypes } from '@/components/records/record-queries';
import { isCancellable } from './how-to-cancel';
import { RecordCancellation } from './record-cancellation';
import { RecordPriceHistory } from './record-price-history';
import { renewingCostOf } from './renewing-cost-of';

/**
 * What only a renewing commitment has: its price history and a safe way to cancel it. Shown
 * for the Types that say what a cycle costs, and for cancelling those that say how to cancel.
 */
export function RecordRecurring({ record }: { readonly record: RecordView }) {
  const type = useTypes().data?.find(({ key }) => key === record.typeKey);
  if (type === undefined) return null;
  const cost = renewingCostOf(type);
  if (cost === undefined) return null;

  return (
    <>
      <RecordPriceHistory record={record} cost={cost} />
      {isCancellable(type) ? <RecordCancellation record={record} /> : null}
    </>
  );
}
