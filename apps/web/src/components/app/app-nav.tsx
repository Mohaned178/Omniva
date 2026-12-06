'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { APP_MODULES } from '@/lib/modules';
import {
  ACTIVITY_PATH,
  APP_HOME_PATH,
  CALENDAR_PATH,
  CAPTURE_PATH,
  DIGEST_PATH,
  INBOX_PATH,
  modulePath,
  RECURRING_PATH,
  SEARCH_PATH,
  SETTINGS_PATH,
} from '@/lib/routes';
import { NavIcon, type NavIconName } from './nav-icons';

const MAIN_ITEMS: readonly { key: NavIconName; href: string }[] = [
  { key: 'overview', href: APP_HOME_PATH },
  { key: 'capture', href: CAPTURE_PATH },
  { key: 'inbox', href: INBOX_PATH },
  { key: 'search', href: SEARCH_PATH },
  { key: 'calendar', href: CALENDAR_PATH },
  { key: 'recurring', href: RECURRING_PATH },
  { key: 'activity', href: ACTIVITY_PATH },
  { key: 'digest', href: DIGEST_PATH },
];

/** Whether a nav link points at the page shown, or a page inside its section. */
function isCurrent(pathname: string, href: string): boolean {
  return href === APP_HOME_PATH
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

const ITEM =
  'flex min-h-11 shrink-0 items-center rounded-md px-2.5 font-bold text-muted-foreground transition-colors ' +
  'flex-col justify-center gap-0.5 text-[11px] md:flex-row md:justify-start md:gap-3 md:text-sm';

/**
 * The app's one navigation. On a tablet or a computer it is the left sidebar; on a phone it is a
 * bar along the bottom that scrolls sideways, so every destination stays one tap away.
 */
export function AppNav() {
  const t = useTranslations('appShell');
  const modules = useTranslations('modules');
  const pathname = usePathname();
  const settingsCurrent = isCurrent(pathname, SETTINGS_PATH);

  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'bg-paper-raised border-outline fixed inset-x-0 bottom-0 z-20 border-t-2 px-2 py-1.5',
        'md:static md:flex md:flex-1 md:flex-col md:border-t-0 md:bg-transparent md:p-0',
      )}
    >
      <div className="flex gap-1 overflow-x-auto md:flex-1 md:flex-col md:gap-6 md:overflow-visible">
        <ul className="flex gap-1 md:flex-col md:gap-0.5">
          {MAIN_ITEMS.map(({ key, href }) => {
            const current = isCurrent(pathname, href);
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    ITEM,
                    current ? 'bg-foreground text-paper-raised' : 'hover:bg-muted',
                  )}
                >
                  <NavIcon name={key} />
                  <span className="whitespace-nowrap">{t(`nav.${key}`)}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex gap-1 md:flex-col md:gap-0.5">
          {/* A visual group title only: as a label it would also answer a search for "Area". */}
          <p
            aria-hidden="true"
            className="text-faint-foreground hidden px-2.5 pb-1.5 text-[11px] font-extrabold tracking-[0.1em] uppercase md:block"
          >
            {t('nav.areas')}
          </p>
          <ul className="flex gap-1 md:flex-col md:gap-0.5">
            {APP_MODULES.map((module) => (
              <li key={module}>
                <AreaLink
                  module={module}
                  label={modules(module)}
                  current={isCurrent(pathname, modulePath(module))}
                />
              </li>
            ))}
          </ul>
        </div>

        <ul className="flex md:mt-auto">
          <li>
            <Link
              href={SETTINGS_PATH}
              aria-current={settingsCurrent ? 'page' : undefined}
              className={cn(
                ITEM,
                settingsCurrent ? 'bg-foreground text-paper-raised' : 'hover:bg-muted',
              )}
            >
              <span aria-hidden="true" className="size-5 rounded-full border-2 border-current" />
              <span>{t('nav.settings')}</span>
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}

function AreaLink({
  module,
  label,
  current,
}: {
  readonly module: LifeModule;
  readonly label: string;
  readonly current: boolean;
}) {
  return (
    <Link
      href={modulePath(module)}
      aria-current={current ? 'page' : undefined}
      className={cn(
        ITEM,
        'border-2 font-semibold md:py-1.5',
        current ? 'border-outline text-foreground' : 'hover:bg-muted border-transparent',
      )}
      style={current ? { background: `var(--area-${module}-tint)` } : undefined}
    >
      <span
        aria-hidden="true"
        className="border-outline size-3.5 shrink-0 rounded-[4px] border-2"
        style={{ background: `var(--area-${module})` }}
      />
      <span className="whitespace-nowrap">{label}</span>
    </Link>
  );
}
