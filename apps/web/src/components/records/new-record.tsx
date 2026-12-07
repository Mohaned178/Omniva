'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCapture } from '@/components/capture/capture-queries';
import { INBOX_PATH, modulePath } from '@/lib/routes';
import { QueryStatus } from '@/components/ui/query-status';
import { RecordForm } from './record-form';
import { useTypes } from './record-queries';
import { useTypeWording } from './use-type-wording';

/** The longest name a record may have, so a long capture's first line still fits. */
const MAX_TITLE_LENGTH = 200;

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
  const firstLine = capture.data?.text?.split('\n')[0]?.trim().slice(0, MAX_TITLE_LENGTH);
  return (
    <RecordForm
      type={type}
      heading={wording.newType(type.key)}
      cancelPath={captureId === undefined ? modulePath(type.homeModule) : INBOX_PATH}
      {...(captureId !== undefined && { captureId })}
      {...(firstLine !== undefined && firstLine !== '' && { initialTitle: firstLine })}
    />
  );
}
