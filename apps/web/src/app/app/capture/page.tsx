import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CapturePage } from '@/components/capture/capture-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('capture');
  return { title: t('heading') };
}

/** Quick add: capture text, a photo or a file in a moment. */
export default function AppCapturePage() {
  return <CapturePage />;
}
