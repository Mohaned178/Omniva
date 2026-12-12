'use client';

import type { SearchHit } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { useTypeWording } from '@/components/records/use-type-wording';
import { useShortAreaName } from '@/components/ui/area-name';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { RecordRow } from '@/components/ui/record-row';
import { GENERAL_MODULE } from '@/lib/modules';
import { INBOX_PATH, recordPath } from '@/lib/routes';

/** A part of a result's second line; the key keeps its place among the others. */
interface Part {
  readonly key: string;
  readonly node: ReactNode;
}

/**
 * Names that read as one list for a screen reader, though they sit inside the row's one link,
 * where a real list could not go. "Family wagon, Cover plan".
 */
function InlineList({
  label,
  items,
}: {
  readonly label: string;
  readonly items: readonly { readonly id: string; readonly name: string }[];
}) {
  return (
    <span role="list" aria-label={label}>
      {items.map(({ id, name }, index) => (
        <Fragment key={id}>
          {index === 0 ? null : <span aria-hidden="true">, </span>}
          <span role="listitem">{name}</span>
        </Fragment>
      ))}
    </span>
  );
}

function DotSeparated({ parts }: { readonly parts: readonly Part[] }) {
  return (
    <>
      {parts.map(({ key, node }, index) => (
        <Fragment key={key}>
          {index === 0 ? null : ' · '}
          {node}
        </Fragment>
      ))}
    </>
  );
}

/** "3 files attached: invoice.pdf, mot.pdf": the count as Figma says it, and the names it counts. */
function FilesPart({ files }: { readonly files: SearchHit['files'] }) {
  const t = useTranslations('search');
  return (
    <>
      {t('filesAttached', { count: files.length })}:{' '}
      <InlineList label={t('filesLabel')} items={files} />
    </>
  );
}

/**
 * One result (Figma "Record row"): a record, or a Capture still waiting in the Inbox. The row
 * is the link; what a result is linked to, what is attached to it and its tags are said in its
 * second line, so nothing the search finds is left out.
 */
export function SearchHitRow({ hit }: { readonly hit: SearchHit }) {
  const t = useTranslations('search');
  const wording = useTypeWording();
  const areaName = useShortAreaName();

  if (hit.kind === 'capture') {
    const title = hit.text ?? hit.emailSubject ?? hit.files[0]?.name ?? '';
    const parts: Part[] = [{ key: 'inbox', node: t('inInbox') }];
    if (hit.files.length > 0) parts.push({ key: 'files', node: <FilesPart files={hit.files} /> });
    return (
      <RecordRow
        href={INBOX_PATH}
        module={GENERAL_MODULE}
        letter={title}
        title={title}
        secondLine={<DotSeparated parts={parts} />}
        isWrapping
      />
    );
  }

  const parts: Part[] = [
    { key: 'area', node: areaName(hit.homeModule) },
    { key: 'type', node: wording.typeName(hit.typeKey) },
  ];
  if (hit.tags.length > 0)
    parts.push({ key: 'tags', node: t('tagged', { tags: hit.tags.join(', ') }) });
  if (hit.files.length > 0) parts.push({ key: 'files', node: <FilesPart files={hit.files} /> });
  if (hit.links.length > 0) {
    parts.push({
      key: 'links',
      node: (
        <>
          {t('linkedTo')}{' '}
          <InlineList
            label={t('linksLabel')}
            items={hit.links.map(({ id, title }) => ({ id, name: title }))}
          />
        </>
      ),
    });
  }
  return (
    <RecordRow
      href={recordPath(hit.recordId)}
      module={hit.homeModule}
      letter={hit.title}
      title={hit.title}
      secondLine={<DotSeparated parts={parts} />}
      isWrapping
      {...(hit.isArchived && {
        status: <LifecyclePill state="archived">{t('archived')}</LifecyclePill>,
      })}
    />
  );
}
