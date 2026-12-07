'use client';

import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { AreaMark } from '@/components/ui/area-mark';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { APP_MODULES } from '@/lib/modules';
import {
  ACTIVITY_PATH,
  DIGEST_PATH,
  modulePath,
  RECURRING_PATH,
  SETTINGS_PATH,
} from '@/lib/routes';
import { cn } from '@/lib/utils';
import { AccountBlock } from './account-block';
import { isCurrentPath } from './current-path';
import { NavIcon } from './nav-icons';
import { NAV_ICON_SIZE, navItemClassName } from './nav-item-styles';

const OTHER_ITEMS: readonly {
  key: 'recurring' | 'activity' | 'digest' | 'settings';
  href: string;
}[] = [
  { key: 'recurring', href: RECURRING_PATH },
  { key: 'activity', href: ACTIVITY_PATH },
  { key: 'digest', href: DIGEST_PATH },
  { key: 'settings', href: SETTINGS_PATH },
];

const ROW = 'text-body flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 transition-colors';

/**
 * The phone bar's "More" slot and the sheet it opens: the areas, then Recurring, Activity, Digest
 * and Settings, then the signed-in email and Sign out. The sheet is a dialog, not a second
 * navigation: the app's one `<nav>` is the bar itself.
 */
export function MoreSheet({
  areaCounts,
  email,
  onSignOut,
  isSigningOut,
}: {
  readonly areaCounts: ReadonlyMap<LifeModule, number>;
  readonly email: string;
  readonly onSignOut: () => void;
  readonly isSigningOut: boolean;
}) {
  const t = useTranslations('appShell');
  const modules = useTranslations('modules');
  const pathname = usePathname();
  const areasLabelId = useId();
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  // The slot is filled when the page shown is one of those the sheet holds.
  const holdsCurrentPage =
    OTHER_ITEMS.some(({ href }) => isCurrentPath(pathname, href)) ||
    APP_MODULES.some((module) => isCurrentPath(pathname, modulePath(module)));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className={navItemClassName(holdsCurrentPage)}>
          <NavIcon name="more" className={NAV_ICON_SIZE} />
          {t('nav.more')}
        </button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>{t('more.title')}</SheetTitle>
        </SheetHeader>
        <div className="space-y-1">
          <p id={areasLabelId} className="text-eyebrow text-faint-foreground px-3 pb-1 uppercase">
            {t('nav.areas')}
          </p>
          <ul aria-labelledby={areasLabelId} className="space-y-0.5">
            {APP_MODULES.map((module) => {
              const current = isCurrentPath(pathname, modulePath(module));
              const count = areaCounts.get(module);
              return (
                <li key={module}>
                  <Link
                    href={modulePath(module)}
                    aria-current={current ? 'page' : undefined}
                    onClick={close}
                    className={cn(ROW, current ? 'bg-primary-tint' : 'hover:bg-muted')}
                  >
                    <AreaMark module={module} />
                    <span className="min-w-0 flex-1">{modules(module)}</span>
                    {count !== undefined && (
                      <>
                        <span aria-hidden="true" className="text-secondary text-faint-foreground">
                          {count}
                        </span>
                        <span className="sr-only">{t('nav.areaRecords', { count })}</span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <ul className="space-y-0.5">
          {OTHER_ITEMS.map(({ key, href }) => {
            const current = isCurrentPath(pathname, href);
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  onClick={close}
                  className={cn(ROW, 'text-label', current ? 'bg-primary-tint' : 'hover:bg-muted')}
                >
                  <NavIcon name={key} />
                  {t(`nav.${key}`)}
                </Link>
              </li>
            );
          })}
        </ul>
        <AccountBlock
          email={email}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
          className="border-border border-t-2 px-3 pt-4"
        />
      </SheetContent>
    </Sheet>
  );
}
