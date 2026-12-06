'use client';

import { PublicPageSchema, type PublicPage } from '@omniva/schemas';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { API_URL } from '@/lib/api';

/** The public page a path shows; the site's root is its home page. */
function publicPageAt(pathname: string): PublicPage | undefined {
  const parsed = PublicPageSchema.safeParse(pathname.replace(/^\/+|\/+$/g, '') || 'home');
  return parsed.success ? parsed.data : undefined;
}

/**
 * Counts a view of each public page (spec, Measurement): the page's name and nothing else, with
 * no cookie, session, referrer or address kept, so the site needs no consent banner. Renders
 * nothing; a count that fails is let go.
 */
export function PageViewBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    const page = publicPageAt(pathname);
    if (page === undefined) return;
    void fetch(new URL('/v1/page-views', API_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
