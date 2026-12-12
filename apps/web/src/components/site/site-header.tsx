import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { LogoMark } from '@/components/art/logo-mark';
import { ButtonLink } from '@/components/ui/button-link';
import { SIGN_IN_PATH, SIGN_UP_PATH } from '@/lib/routes';
import { SiteNav } from './site-nav';

/** The pages the navigation reaches, in the order Figma draws them. */
export const SITE_PAGES = [
  { href: '/features', key: 'features' },
  { href: '/how-it-works', key: 'howItWorks' },
  { href: '/pricing', key: 'pricing' },
  { href: '/faq', key: 'faq' },
  { href: '/privacy', key: 'privacy' },
] as const;

/**
 * The public site's header (Figma "Site header"): the logo, the Main navigation, Sign in and Get
 * started, on the paper with no rule under it. On a phone or tablet the navigation wraps onto its
 * own row rather than hiding behind a menu.
 */
export function SiteHeader() {
  const t = useTranslations('site');
  const app = useTranslations('app');
  const items = SITE_PAGES.map(({ href, key }) => ({ href, label: t(`nav.${key}`) }));
  return (
    <header className="flex flex-wrap items-center gap-x-7 gap-y-1 px-4 py-3 sm:px-8 xl:px-16 xl:py-4.5">
      <Link
        href="/"
        className="font-display text-card-title order-1 flex min-h-11 items-center gap-2.5 rounded-md"
      >
        <LogoMark size={30} />
        {app('name')}
      </Link>
      <div className="order-3 w-full xl:order-2 xl:w-auto xl:flex-1">
        <SiteNav items={items} label={t('mainNav')} />
      </div>
      <div className="order-2 ms-auto flex items-center gap-7 xl:order-3 xl:ms-0">
        <Link
          href={SIGN_IN_PATH}
          className="text-label text-primary-text inline-flex min-h-11 items-center rounded-md underline"
        >
          {t('signIn')}
        </Link>
        <ButtonLink href={SIGN_UP_PATH}>{t('getStarted')}</ButtonLink>
      </div>
    </header>
  );
}
