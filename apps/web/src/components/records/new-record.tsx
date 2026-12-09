'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCapture } from '@/components/capture/capture-queries';
import { INBOX_PATH, modulePath } from '@/lib/routes';
import { QueryStatus } from '@/components/ui/query-status';
import { RecordForm } from './record-form';
import { useTypes } from './record-queries';
import { useTypeWording } from './use-type-wording';

/** Creating a record of the Type the path names, or sorting a Capture into one. */
export function NewRecord({
  typeKey,
  captureId,
}: {
  readonly typeKey: string;
  /** The Capture being sorted into the record. */
  readonly captureId?: string | undefined;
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
    />
  );
}
