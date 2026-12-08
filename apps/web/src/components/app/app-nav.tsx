'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { AreaMark } from '@/components/ui/area-mark';
import { APP_MODULES } from '@/lib/modules';
import {
  ACTIVITY_PATH,
  APP_HOME_PATH,
  CALENDAR_PATH,
  INBOX_PATH,
  modulePath,
  RECURRING_PATH,
  SETTINGS_PATH,
} from '@/lib/routes';
import { cn } from '@/lib/utils';
import { AddMenu } from './add-menu';
import { isCurrentPath } from './current-path';
import { MoreSheet } from './more-sheet';
import { NavIcon, type NavIconName } from './nav-icons';
import { NAV_ICON_SIZE, navItemClassName } from './nav-item-styles';
import { useAreaRecordCounts, useInboxCount } from './nav-counts';

const BOTTOM_ITEMS: readonly { key: 'activity' | 'settings'; href: string }[] = [
  { key: 'activity', href: ACTIVITY_PATH },
  { key: 'settings', href: SETTINGS_PATH },
];

/** The Add menu opens above the whole bar: the circle sits 14px under the bar's top edge, plus the usual 8px gap. */
const PHONE_ADD_MENU_OFFSET = 22;

/**
 * The app's one navigation, laid out by CSS for each size. From the medium width up it is the
 * sidebar's list: Overview, Inbox, Calendar, Recurring, then the areas, which scroll, and Activity
 * and Settings pinned at the bottom. Below it, it is the phone's bottom bar of five slots:
 * Overview, Calendar, Add, Inbox and More. The items that belong to one size only are not
 * displayed at the other, so a screen reader meets each destination once. The order in the page
 * follows the order on screen at both sizes.
 */
export function AppNav({
  email,
  onSignOut,
  isSigningOut,
}: {
  readonly email: string;
  readonly onSignOut: () => void;
  readonly isSigningOut: boolean;
}) {
  const t = useTranslations('appShell');
  const pathname = usePathname();
  const inboxCount = useInboxCount();
  const areaCounts = useAreaRecordCounts();
  const current = (href: string) => isCurrentPath(pathname, href);

  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        // Phone: the bar along the bottom edge, with room under the slots for the home indicator.
        'bg-paper-raised border-outline fixed inset-x-0 bottom-0 z-20 border-t-2',
        'px-[max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]',
        // From md: the sidebar's list, filling what is left between the search field and the account.
        'md:static md:z-auto md:mt-4 md:[@media(max-height:899px)]:mt-2 md:flex md:min-h-0 md:flex-1 md:flex-col md:gap-1.5 md:border-t-0 md:bg-transparent md:p-0',
      )}
    >
      <ul className="flex items-center md:flex-col md:items-stretch md:gap-1.5 md:[@media(max-height:899px)]:gap-1">
        <MainItem href={APP_HOME_PATH} icon="overview" current={current(APP_HOME_PATH)}>
          {t('nav.overview')}
        </MainItem>
        <MainItem
          href={INBOX_PATH}
          icon="inbox"
          current={current(INBOX_PATH)}
          className="hidden md:block"
          count={inboxCount}
          showCount
        >
          {t('nav.inbox')}
        </MainItem>
        <MainItem href={CALENDAR_PATH} icon="calendar" current={current(CALENDAR_PATH)}>
          {t('nav.calendar')}
        </MainItem>
        <li className="flex flex-1 justify-center py-1 md:hidden">
          <AddMenu side="top" align="center" sideOffset={PHONE_ADD_MENU_OFFSET}>
            <button
              type="button"
              aria-label={t('nav.add')}
              className="bg-primary text-primary-foreground border-outline shadow-card flex size-13 items-center justify-center rounded-full border-2"
            >
              <NavIcon name="capture" className="size-6.5 stroke-[2.6]" />
            </button>
          </AddMenu>
        </li>
        <MainItem
          href={INBOX_PATH}
          icon="inbox"
          current={current(INBOX_PATH)}
          className="md:hidden"
          count={inboxCount}
        >
          {t('nav.inbox')}
        </MainItem>
        <li className="flex-1 md:hidden">
          <MoreSheet
            areaCounts={areaCounts}
            email={email}
            onSignOut={onSignOut}
            isSigningOut={isSigningOut}
          />
        </li>
        <MainItem
          href={RECURRING_PATH}
          icon="recurring"
          current={current(RECURRING_PATH)}
          className="hidden md:block"
        >
          {t('nav.recurring')}
        </MainItem>
      </ul>

      <div className="hidden min-h-24 flex-1 flex-col gap-1.5 md:[@media(max-height:899px)]:gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex -mx-1 px-1 -my-1 py-1">
        {/* A visual group title only: as a label it would also answer a search for "Area". */}
        <p
          aria-hidden="true"
          className="text-eyebrow text-faint-foreground pt-3.5 md:[@media(max-height:899px)]:pt-1.5 ps-2.5 uppercase"
        >
          {t('nav.areas')}
        </p>
        <ul className="flex flex-col gap-0.5">
          {APP_MODULES.map((module) => (
            <li key={module}>
              <AreaLink
                module={module}
                count={areaCounts.get(module)}
                current={current(modulePath(module))}
              />
            </li>
          ))}
        </ul>
      </div>

      <ul className="hidden flex-col gap-1.5 md:[@media(max-height:899px)]:gap-1 md:flex">
        {BOTTOM_ITEMS.map(({ key, href }) => (
          <MainItem key={key} href={href} icon={key} current={current(href)}>
            {t(`nav.${key}`)}
          </MainItem>
        ))}
      </ul>
    </nav>
  );
}

/** One of the main items, as a slot of the phone bar or a row of the sidebar (see `navItemClassName`). */
function MainItem({
  href,
  icon,
  current,
  children,
  className,
  count = 0,
  showCount = false,
}: {
  readonly href: string;
  readonly icon: NavIconName;
  readonly current: boolean;
  readonly children: string;
  readonly className?: string;
  /** How many are waiting, said to a screen reader; shown as the bubble when `showCount`. */
  readonly count?: number;
  readonly showCount?: boolean;
}): ReactNode {
  const t = useTranslations('appShell.nav');
  return (
    <li className={cn('flex-1 md:flex-none', className)}>
      <Link
        href={href}
        aria-current={current ? 'page' : undefined}
        className={navItemClassName(current)}
      >
        <NavIcon name={icon} className={NAV_ICON_SIZE} />
        <span className="md:flex-1">{children}</span>
        {count > 0 && (
          <>
            {showCount && (
              <span
                aria-hidden="true"
                className="bg-area-assets border-outline rounded-full border-[1.5px] px-2 py-0.5 text-xs leading-4 font-bold"
              >
                {count}
              </span>
            )}
            <span className="sr-only">{t('waiting', { count })}</span>
          </>
        )}
      </Link>
    </li>
  );
}

/** One area of the sidebar: its ink square, its name and a quiet count of the records in it. */
function AreaLink({
  module,
  count,
  current,
}: {
  readonly module: LifeModule;
  readonly count: number | undefined;
  readonly current: boolean;
}) {
  const t = useTranslations('appShell.nav');
  const modules = useTranslations('modules');
  const short = useTranslations('modulesShort');
  // The sidebar shows the short name (as in the design); a screen reader hears the rest of the
  // full name after it, so the visible text stays inside the accessible name (WCAG 2.5.3).
  const full = modules(module);
  const visible = short(module);
  const rest = full.startsWith(visible)
    ? full.slice(visible.length)
    : t('fullNameAfterShort', { full });
  return (
    <Link
      href={modulePath(module)}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'text-foreground text-body flex items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] md:[@media(max-height:899px)]:py-[3px] md:[@media(max-height:799px)]:py-[2px] leading-[23px] transition-colors',
        current ? 'bg-primary-tint' : 'hover:bg-muted',
      )}
    >
      <AreaMark module={module} className="border-[1.5px]" />
      <span className="min-w-0 flex-1 truncate">
        {visible}
        <span className="sr-only">{rest}</span>
      </span>
      {count !== undefined && (
        <>
          <span aria-hidden="true" className="text-secondary text-faint-foreground">
            {count}
          </span>
          <span className="sr-only">{t('areaRecordsAfterName', { count })}</span>
        </>
      )}
    </Link>
  );
}
