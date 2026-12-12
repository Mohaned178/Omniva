import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { APP_HOME_PATH } from '@/lib/routes';
import { LogoMark } from '@/components/art/logo-mark';

/** The Omniva logo, a link home: in the phone's top bar and at the top of the sidebar. */
export function AppLogo() {
  const app = useTranslations('app');
  return (
    <Link
      href={APP_HOME_PATH}
      className="font-display text-card-title me-auto flex items-center gap-2.5 rounded-md md:me-0 md:self-start md:pb-3.5"
    >
      <LogoMark />
      {app('name')}
    </Link>
  );
}
