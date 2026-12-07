import { APP_HOME_PATH } from '@/lib/routes';

/** Whether a navigation link points at the page shown, or at a page inside its section. */
export function isCurrentPath(pathname: string, href: string): boolean {
  return href === APP_HOME_PATH
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
