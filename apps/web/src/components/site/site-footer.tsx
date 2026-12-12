import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { LogoMark } from '@/components/art/logo-mark';
import { SITE_PAGES } from './site-pages';

/** The public site's footer (Figma "Site footer"): the brand and tagline, the pages, and the copyright. */
export function SiteFooter() {
  const t = useTranslations('site');
  const app = useTranslations('app');
  return (
    <footer className="bg-paper-raised border-outline border-t-2">
      <div className="mx-auto flex w-full max-w-360 flex-col gap-4 px-4 py-9 sm:px-8 xl:flex-row xl:items-center xl:gap-7 xl:px-16">
        <div className="flex flex-col gap-1.5 xl:flex-1">
          <p className="text-label flex items-center gap-2.5">
            <LogoMark size={24} />
            {app('name')}
          </p>
          <p className="text-secondary text-muted-foreground">{t('footer.tagline')}</p>
        </div>
        <nav aria-label={t('footerNav')}>
          <ul className="flex flex-wrap gap-x-5.5">
            {SITE_PAGES.map(({ href, key }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="text-secondary inline-flex min-h-11 items-center rounded-md hover:underline"
                >
                  {t(`nav.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-secondary text-faint-foreground">{t('footer.copyright')}</p>
      </div>
    </footer>
  );
}
