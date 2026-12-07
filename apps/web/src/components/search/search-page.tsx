'use client';

import type { SearchHit, SearchQuery, SmartView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { useTypeWording } from '@/components/records/use-type-wording';
import { LifecyclePill } from '@/components/ui/lifecycle-pill';
import { Button } from '@/components/ui/button';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormField } from '@/components/ui/form-field';
import { INBOX_PATH, recordPath, SEARCH_TEXT_PARAM, searchPath } from '@/lib/routes';
import { useDeleteSmartView, useSaveSmartView, useSearch, useSmartViews } from './search-queries';

/** What the address asks: the words, and a Type or tag when a smart view narrowed them. */
function queryOf(params: URLSearchParams): SearchQuery | null {
  const q = params.get(SEARCH_TEXT_PARAM)?.trim() ?? '';
  if (q === '') return null;
  const typeKey = params.get('typeKey');
  const tag = params.get('tag');
  return {
    q,
    ...(typeKey !== null && typeKey !== '' && { typeKey }),
    ...(tag !== null && tag !== '' && { tag }),
  };
}

/** Search (spec I127–I129): anything in the workspace in seconds, and the searches saved by name. */
export function SearchPage() {
  const t = useTranslations('search');
  const query = queryOf(useSearchParams());

  return (
    <section className="space-y-6">
      <FocusedHeading>{t('heading')}</FocusedHeading>
      <p className="text-muted-foreground">{t('intro')}</p>
      <SearchForm key={query?.q ?? ''} initialText={query?.q ?? ''} />
      <SavedSearches />
      {query === null ? null : <Results query={query} />}
    </section>
  );
}

function SearchForm({ initialText }: { readonly initialText: string }) {
  const t = useTranslations('search');
  const router = useRouter();
  const [text, setText] = useState(initialText);

  function run(event: SyntheticEvent): void {
    event.preventDefault();
    if (text.trim() !== '') router.push(searchPath({ q: text.trim() }));
  }

  return (
    <form role="search" onSubmit={run} className="flex flex-wrap items-end gap-3">
      <div className="min-w-64 flex-1">
        <FormField
          label={t('label')}
          type="search"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </div>
      <Button type="submit">{t('run')}</Button>
    </form>
  );
}

function SavedSearches() {
  const t = useTranslations('search');
  const views = useSmartViews();
  const remove = useDeleteSmartView();
  if (!views.data || views.data.length === 0) return null;

  return (
    <div className="space-y-2">
      <h2 className="text-lg font-medium">{t('saved.heading')}</h2>
      <ul aria-label={t('saved.listLabel')} className="flex flex-wrap gap-3">
        {views.data.map((view) => (
          <SavedSearch
            key={view.id}
            view={view}
            onDelete={() => {
              remove.mutate(view.id);
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function SavedSearch({
  view,
  onDelete,
}: {
  readonly view: SmartView;
  readonly onDelete: () => void;
}) {
  const t = useTranslations('search');
  return (
    <li className="flex items-center gap-2 rounded-md border px-3 py-1.5">
      <Link href={searchPath(view.query)} className="underline underline-offset-4">
        {view.name}
      </Link>
      <Button
        variant="outline"
        className="px-2 py-0.5 text-sm"
        aria-label={t('saved.delete', { name: view.name })}
        onClick={onDelete}
      >
        {t('saved.remove')}
      </Button>
    </li>
  );
}

function Results({ query }: { readonly query: SearchQuery }) {
  const t = useTranslations('search');
  const search = useSearch(query);

  if (search.isError) return <p role="alert">{t('failed')}</p>;
  if (search.data === undefined) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('searching')}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      {query.typeKey === undefined && query.tag === undefined ? null : (
        <p className="text-muted-foreground text-sm">
          {t('narrowedTo', { narrowing: [query.typeKey, query.tag].filter(Boolean).join(', ') })}
        </p>
      )}
      {search.data.length === 0 ? (
        <p>{t('nothing', { text: query.q })}</p>
      ) : (
        <ul aria-label={t('resultsLabel')} className="space-y-4">
          {search.data.map((hit) => (
            <Hit key={hit.kind === 'record' ? hit.recordId : hit.captureId} hit={hit} />
          ))}
        </ul>
      )}
      <SaveSearch query={query} />
    </div>
  );
}

function SaveSearch({ query }: { readonly query: SearchQuery }) {
  const t = useTranslations('search');
  const save = useSaveSmartView();
  const [name, setName] = useState('');

  function submit(event: SyntheticEvent): void {
    event.preventDefault();
    if (name.trim() === '') return;
    save.mutate(
      { name: name.trim(), query },
      {
        onSuccess: () => {
          setName('');
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 border-t pt-4">
      <div className="min-w-64 flex-1">
        <FormField
          label={t('save.name')}
          hint={t('save.hint')}
          value={name}
          maxLength={60}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>
      <Button type="submit" variant="outline" disabled={save.isPending}>
        {t('save.submit')}
      </Button>
      {save.isSuccess ? <p role="status">{t('save.saved')}</p> : null}
      {save.isError ? <p role="alert">{t('save.failed')}</p> : null}
    </form>
  );
}

function Hit({ hit }: { readonly hit: SearchHit }) {
  const t = useTranslations('search');
  const wording = useTypeWording();

  if (hit.kind === 'capture') {
    return (
      <li className="space-y-2 rounded-md border p-4">
        <p className="whitespace-pre-wrap">{hit.text ?? hit.emailSubject}</p>
        <p className="text-muted-foreground text-sm">
          {t('inInbox')}{' '}
          <Link href={INBOX_PATH} className="underline">
            {t('openInbox')}
          </Link>
        </p>
        <Attachments files={hit.files} links={[]} />
      </li>
    );
  }
  return (
    <li className="space-y-2 rounded-md border p-4">
      <p className="flex flex-wrap items-center gap-2">
        <Link href={recordPath(hit.recordId)} className="text-lg font-medium underline">
          {hit.title}
        </Link>
        <span className="text-muted-foreground text-sm">{wording.typeName(hit.typeKey)}</span>
        {hit.isArchived ? <LifecyclePill state="archived">{t('archived')}</LifecyclePill> : null}
      </p>
      {hit.tags.length > 0 ? (
        <p className="text-muted-foreground text-sm">{hit.tags.join(', ')}</p>
      ) : null}
      <Attachments files={hit.files} links={hit.links} />
    </li>
  );
}

/** What is attached to a result: its files and the records it is linked to. */
function Attachments({
  files,
  links,
}: {
  readonly files: SearchHit['files'];
  readonly links: readonly { readonly id: string; readonly title: string }[];
}) {
  const t = useTranslations('search');
  return (
    <>
      {files.length > 0 ? (
        <ul aria-label={t('filesLabel')} className="text-sm">
          {files.map(({ id, name }) => (
            <li key={id}>{name}</li>
          ))}
        </ul>
      ) : null}
      {links.length > 0 ? (
        <ul aria-label={t('linksLabel')} className="flex flex-wrap gap-3 text-sm">
          {links.map(({ id, title }) => (
            <li key={id}>
              <Link href={recordPath(id)} className="underline">
                {title}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
