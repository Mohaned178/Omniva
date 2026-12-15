'use client';

import type { LinkView } from '@omniva/schemas';
import { Boxes } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRecordLinks } from '@/components/links/link-queries';
import { QueryStatus } from '@/components/ui/query-status';
import { useTypes } from '@/components/records/record-queries';
import { recordPath } from '@/lib/routes';
import { SectionCard } from '@/components/ui/section-card';

const INSURANCE_POLICY_TYPE_KEY = 'insurance_policy';
const LOAN_TYPE_KEY = 'loan';

/** The groups the page names, in the order a user asks about them. */
const GROUPS = [
  'documents',
  'policies',
  'loans',
  'commitments',
  'people',
  'replaces',
  'replacedBy',
  'other',
] as const;
type Group = (typeof GROUPS)[number];

/**
 * What is linked to an Item, sorted into what the user looks for: its documents, the policies
 * that cover it, its loans and other commitments, the people involved, what it replaces or is replaced by, and anything else under Other
 * (spec H2 96). The costs, history and every link have their own sections on the page.
 */
export function ItemConnections({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('assets.connections');
  const links = useRecordLinks(recordId);
  const types = useTypes();
  if (links.data === undefined || types.data === undefined) {
    return <QueryStatus isError={links.isError || types.isError} />;
  }
  const blockOf = (typeKey: string) => types.data.find(({ key }) => key === typeKey)?.block;
  const groupOf = ({ relationship, direction, record }: LinkView): Group => {
    if (relationship === 'replaces') return direction === 'outgoing' ? 'replaces' : 'replacedBy';
    if (blockOf(record.typeKey) === 'document') return 'documents';
    if (blockOf(record.typeKey) === 'person') return 'people';
    if (record.typeKey === INSURANCE_POLICY_TYPE_KEY) return 'policies';
    if (record.typeKey === LOAN_TYPE_KEY) return 'loans';
    if (blockOf(record.typeKey) === 'obligation') return 'commitments';
    // Whatever else is linked still belongs here; the summary never says nothing is linked.
    return 'other';
  };
  const grouped = GROUPS.map((group) => ({
    group,
    links: links.data.filter((link) => groupOf(link) === group),
  })).filter(({ links: inGroup }) => inGroup.length > 0);

  return (
    <SectionCard title={t('heading')} icon={Boxes}>
      {grouped.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          {grouped.map(({ group, links: inGroup }) => (
            <div key={group} className="contents">
              <dt className="text-muted-foreground">{t(group)}</dt>
              <dd>
                <ul className="space-y-1">
                  {inGroup.map(({ id, record }) => (
                    <li key={id}>
                      <Link href={recordPath(record.id)} className="underline">
                        {record.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </SectionCard>
  );
}
