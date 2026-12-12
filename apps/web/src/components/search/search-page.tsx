'use client';

import type { SearchQuery } from '@omniva/schemas';
import { Search } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { type SyntheticEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { SEARCH_TEXT_PARAM, searchPath } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { SavedSearches } from './saved-searches';
import { SearchHitRow } from './search-hit-row';
import { useSaveSmartView, useSearch } from './search-queries';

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
    <section className="grid gap-5 md:gap-7">
      <PageHeader
        title={t('heading')}
        description={t('intro')}
        titleClassName="text-[30px] leading-[1.05] tracking-[-0.03em] md:text-[44px]"
      />
      <SearchForm key={query?.q ?? ''} initialText={query?.q ?? ''} />
      <div
        className={cn(
          'grid items-start gap-6',
          query !== null && 'lg:grid-cols-[minmax(0,1fr)_320px]',
        )}
      >
        {query === null ? null : <Results query={query} />}
        <SavedSearches className={cn(query === null && 'lg:max-w-[320px]')} />
      </div>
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
    <form role="search" onSubmit={run} className="flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <FormField
          label={t('label')}
          type="search"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </div>
      <Button type="submit" className="shrink-0">
        {t('run')}
      </Button>
    </form>
  );
}

/** What the search found, in a card that counts it, with the form to save the search below. */
function Results({ query }: { readonly query: SearchQuery }) {
  const t = useTranslations('search');
  const search = useSearch(query);

  if (search.data === undefined) {
    return (
      <SectionCard title={t('resultsLabel')} icon={Search} className="p-5 md:p-6">
        <QueryStatus
          isError={search.isError}
          shape="rows"
          loadingLabel={t('searching')}
          errorMessage={t('failed')}
        />
      </SectionCard>
    );
  }
  const narrowing = [query.typeKey, query.tag].filter(Boolean).join(', ');
  return (
    <div className="grid gap-6">
      <SectionCard
        title={
          search.data.length === 0
            ? t('nothing', { text: query.q })
            : t('resultsTitle', { count: search.data.length, text: query.q })
        }
        icon={Search}
        className="p-5 md:p-6"
        {...(narrowing !== '' && { description: t('narrowedTo', { narrowing }) })}
      >
        {search.data.length === 0 ? null : (
          <ul aria-label={t('resultsLabel')} className="grid grid-cols-[minmax(0,1fr)] gap-3">
            {search.data.map((hit) => (
              <li key={hit.kind === 'record' ? hit.recordId : hit.captureId}>
                <SearchHitRow hit={hit} />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <SaveSearch query={query} />
    </div>
  );
}

function SaveSearch({ query }: { readonly query: SearchQuery }) {
  const t = useTranslations('search');
  const save = useSaveSmartView();
  const [name, setName] = useState('');
  const hintId = useId();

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
    <form
      onSubmit={submit}
      className="bg-paper-raised border-outline shadow-card grid gap-3 rounded-[22px] border-2 p-5 md:p-6"
    >
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <FormField
            label={t('save.name')}
            aria-describedby={hintId}
            value={name}
            maxLength={60}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </div>
        <Button type="submit" variant="outline" disabled={save.isPending} className="shrink-0">
          {t('save.submit')}
        </Button>
      </div>
      <p id={hintId} className="text-secondary text-muted-foreground">
        {t('save.hint')}
      </p>
      {save.isSuccess ? <p role="status">{t('save.saved')}</p> : null}
      {save.isError ? <p role="alert">{t('save.failed')}</p> : null}
    </form>
  );
}
