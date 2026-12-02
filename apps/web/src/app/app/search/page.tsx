import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SearchPage } from '@/components/search/search-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('search');
  return { title: t('heading') };
}

/** Search: the question is read from the address in the browser (ADR 0019). */
export default function AppSearchPage() {
  return (
    <Suspense>
      <SearchPage />
    </Suspense>
  );
}
