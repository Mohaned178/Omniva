'use client';

import type { RecordView } from '@omniva/schemas';
import { ItemClaims } from './item-claims';
import { ItemConnections } from './item-connections';
import { ItemDisposal } from './item-disposal';
import { ItemUpkeep } from './item-upkeep';
import { ItemWarranty } from './item-warranty';

/**
 * What an Item's page adds to a record's: whether it is under warranty, everything connected to
 * it, the work done to it, the claims made for it and what happens when it is disposed of
 * (spec H2 94–100).
 */
export function RecordItem({ record }: { readonly record: RecordView }) {
  return (
    <>
      <ItemWarranty record={record} />
      <ItemConnections recordId={record.id} />
      <ItemUpkeep record={record} />
      <ItemClaims record={record} />
      <ItemDisposal record={record} />
    </>
  );
}
