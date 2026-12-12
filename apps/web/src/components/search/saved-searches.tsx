'use client';

import type { SmartView } from '@omniva/schemas';
import { Search } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { SectionCard } from '@/components/ui/section-card';
import { cn } from '@/lib/utils';
import { searchPath } from '@/lib/routes';
import { useDeleteSmartView, useSmartViews } from './search-queries';

/** The member's own saved searches (Figma "Card: Saved searches"), each run again by its name. */
export function SavedSearches({ className }: { readonly className?: string }) {
  const t = useTranslations('search');
  const views = useSmartViews();
  const remove = useDeleteSmartView();
  if (!views.data || views.data.length === 0) return null;

  return (
    <SectionCard
      title={t('saved.heading')}
      icon={Search}
      className={cn('gap-2.5 p-5 md:p-6', className)}
    >
      <ul aria-label={t('saved.listLabel')} className="grid gap-1.5">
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
    </SectionCard>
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
    <li className="flex items-center justify-between gap-3">
      <Link
        href={searchPath(view.query)}
        className="text-label text-primary-text hover:text-primary-deep inline-flex min-h-6 min-w-0 items-center break-words underline underline-offset-2"
      >
        {view.name}
      </Link>
      <button
        type="button"
        aria-label={t('saved.delete', { name: view.name })}
        onClick={onDelete}
        className="text-secondary text-muted-foreground hover:text-foreground inline-flex min-h-6 shrink-0 items-center px-1"
      >
        {t('saved.remove')}
      </button>
    </li>
  );
}
