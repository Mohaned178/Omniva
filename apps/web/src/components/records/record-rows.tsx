'use client';

import type { RecordView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { recordPath } from '@/lib/routes';
import { useTypeWording } from './use-type-wording';

/** Records as a list of links to their pages, each with its Type; a note when there are none. */
export function RecordRows({ records }: { readonly records: readonly RecordView[] }) {
  const t = useTranslations('records');
  const wording = useTypeWording();

  if (records.length === 0) return <p className="text-muted-foreground">{t('list.empty')}</p>;
  return (
    <ul className="divide-y rounded-md border">
      {records.map((record) => (
        <li key={record.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-3">
          <Link href={recordPath(record.id)} className="font-medium underline">
            {record.title}
          </Link>
          <span className="text-muted-foreground text-sm">{wording.typeName(record.typeKey)}</span>
        </li>
      ))}
    </ul>
  );
}
