import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/site-footer';
import { PageViewBeacon } from '@/components/site/page-view-beacon';
import { SiteHeader } from '@/components/site/site-header';

/**
 * Public pages: no session, no user data (ADR 0019), and counted without cookies. The footer
 * reads the contact address from the server's settings when a page is asked for, so these pages
 * are rendered per request rather than at build time (lib/site-contact.ts).
 */
export default function PublicLayout({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('site');
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#content"
        className="bg-background sr-only rounded-md p-2 focus:not-sr-only focus:absolute focus:start-2 focus:top-2"
      >
        {t('skipToContent')}
      </a>
      <SiteHeader />
      <main id="content" className="w-full flex-1">
        {children}
      </main>
      <SiteFooter />
      <PageViewBeacon />
    </div>
  );
}
