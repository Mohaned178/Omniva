import { HOW_IT_WORKS_PATH } from '@/lib/routes';

/** The pages the navigation reaches, in the order Figma draws them. */
export const SITE_PAGES = [
  { href: '/features', key: 'features' },
  { href: HOW_IT_WORKS_PATH, key: 'howItWorks' },
  { href: '/pricing', key: 'pricing' },
  { href: '/faq', key: 'faq' },
  { href: '/privacy', key: 'privacy' },
] as const;

/** Pages the footer reaches and the header does not (Figma draws the header without them). */
export const FOOTER_ONLY_PAGES = [{ href: '/terms', key: 'terms' }] as const;
