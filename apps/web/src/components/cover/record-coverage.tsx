'use client';

import type { Coverage } from '@omniva/schemas';
import { ShieldAlert, ShieldQuestion } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { SectionCard } from '@/components/ui/section-card';
import { recordPath } from '@/lib/routes';
import { useCoverage } from './coverage-queries';

/** What may cover a record, and where cover overlaps: shown only where there is something to say. */
export function RecordCoverage({ recordId }: { readonly recordId: string }) {
  const coverage = useCoverage(recordId).data;
  if (coverage === undefined) return null;

  return (
    <>
      <PossibleCover possible={coverage.possiblyCoveredBy} />
      <OverlappingCover policies={coverage.overlappingCover} />
    </>
  );
}

function PossibleCover({ possible }: { readonly possible: Coverage['possiblyCoveredBy'] }) {
  const t = useTranslations('coverage.possible');
  if (possible.length === 0) return null;

  return (
    <SectionCard title={t('heading')} icon={ShieldQuestion} description={t('note')}>
      <ul className="space-y-1">
        {possible.map(({ policy, property }) => (
          <li key={`${policy.id}:${property.id}`}>
            {t.rich('line', {
              policyTitle: policy.title,
              propertyTitle: property.title,
              policy: (title) => <RecordLink recordId={policy.id}>{title}</RecordLink>,
              property: (title) => <RecordLink recordId={property.id}>{title}</RecordLink>,
            })}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function OverlappingCover({ policies }: { readonly policies: Coverage['overlappingCover'] }) {
  const t = useTranslations('coverage.overlapping');
  if (policies.length === 0) return null;

  return (
    <SectionCard title={t('heading')} icon={ShieldAlert} description={t('note')}>
      <ul className="space-y-1">
        {policies.map(({ id, title }) => (
          <li key={id}>
            <RecordLink recordId={id}>{title}</RecordLink>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function RecordLink({
  recordId,
  children,
}: {
  readonly recordId: string;
  readonly children: ReactNode;
}) {
  return (
    <Link href={recordPath(recordId)} className="underline">
      {children}
    </Link>
  );
}
