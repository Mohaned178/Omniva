import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ImportPage } from '@/components/import/import-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('spreadsheetImport');
  return { title: t('heading') };
}

/** Bringing a spreadsheet in as records; its content loads in the browser (ADR 0019). */
export default function AppImportPage() {
  return <ImportPage />;
}
