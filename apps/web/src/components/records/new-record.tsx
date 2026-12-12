'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCapture } from '@/components/capture/capture-queries';
import { INBOX_PATH, modulePath } from '@/lib/routes';
import { QueryStatus } from '@/components/ui/query-status';
import { RecordForm, type PartOf } from './record-form';
import { useRecord, useTypes } from './record-queries';
import { useTypeWording } from './use-type-wording';

/** Creating a record of the Type the path names, or sorting a Capture into one. */
export function NewRecord({
  typeKey,
  captureId,
  partOfId,
}: {
  readonly typeKey: string;
  /** The Capture being sorted into the record. */
  readonly captureId?: string | undefined;
  /** The Plan the new record is to be part of: the user chose "Add a booking" on a Trip. */
  readonly partOfId?: string | undefined;
}) {
  if (partOfId === undefined) return <NewRecordForm typeKey={typeKey} captureId={captureId} />;
  return <NewPartOfRecord typeKey={typeKey} captureId={captureId} partOfId={partOfId} />;
}

/** A new record that is part of a Plan, once the Plan is known; one that is not found is made alone. */
function NewPartOfRecord({
  typeKey,
  captureId,
  partOfId,
}: {
  readonly typeKey: string;
  readonly captureId: string | undefined;
  readonly partOfId: string;
}) {
  const plan = useRecord(partOfId);
  if (plan.data === undefined) return <QueryStatus isError={plan.isError} />;
  return (
    <NewRecordForm
      typeKey={typeKey}
      captureId={captureId}
      {...(plan.data !== null && { partOf: { id: plan.data.id, title: plan.data.title } })}
    />
  );
}

function NewRecordForm({
  typeKey,
  captureId,
  partOf,
}: {
  readonly typeKey: string;
  readonly captureId: string | undefined;
  readonly partOf?: PartOf;
}) {
  const t = useTranslations('inbox');
  const form = useTranslations('records.form');
  const areas = useTranslations('modulesShort');
  const wording = useTypeWording();
  const types = useTypes();
  const capture = useCapture(captureId);

  if (types.data === undefined) return <QueryStatus isError={types.isError} />;
  const type = types.data.find(({ key }) => key === typeKey);
  if (!type) return <QueryStatus isError />;
  if (captureId !== undefined && capture.data === undefined) {
    return <QueryStatus isError={capture.isError} />;
  }
  if (captureId !== undefined && capture.data === null) {
    return (
      <p role="alert">
        {t('alreadySorted')}{' '}
        <Link href={INBOX_PATH} className="underline">
          {t('backToInbox')}
        </Link>
      </p>
    );
  }
  return (
    <RecordForm
      type={type}
      heading={wording.addType(type.key)}
      breadcrumbs={[
        { label: areas(type.homeModule), href: modulePath(type.homeModule) },
        { label: form('crumbNew') },
      ]}
      cancelPath={captureId === undefined ? modulePath(type.homeModule) : INBOX_PATH}
      {...(capture.data !== undefined && capture.data !== null && { capture: capture.data })}
      {...(partOf !== undefined && { partOf })}
    />
  );
}
