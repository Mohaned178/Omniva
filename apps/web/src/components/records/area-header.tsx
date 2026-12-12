'use client';

import type { LifeModule, TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AreaTile } from '@/components/ui/area-mark';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { areaInk } from '@/lib/modules';
import { archivedPath, newRecordPath, newTypePath } from '@/lib/routes';
import { useTypeWording } from './use-type-wording';

const HEADING_CLASS =
  'text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[30px] md:text-[44px] md:leading-[1.05]';

/**
 * An area's head (Figma "Area header"): its tile, "Area", its full name as the page's title, how
 * many records are in use and how many are put away, and "New…", which lists the area's Types.
 */
export function AreaHeader({
  module,
  count,
  archivedCount,
  types,
  isTypesLoading,
  isTypesError,
}: {
  readonly module: LifeModule;
  /** Records in use; undefined while they load. */
  readonly count: number | undefined;
  readonly archivedCount: number | undefined;
  readonly types: readonly TypeDefinition[];
  readonly isTypesLoading: boolean;
  readonly isTypesError: boolean;
}) {
  const t = useTranslations('areaList');
  const name = useTranslations('modules')(module);
  const words = useTranslations(`areaList.areas.${module}`);
  const wording = useTypeWording();

  return (
    <header
      data-slot="area-header"
      className="border-outline shadow-card flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[22px] border-2 p-5 md:p-7"
      style={{ background: areaInk(module, 'tint') }}
    >
      <AreaTile
        module={module}
        letter={name}
        tone="fill"
        className="shadow-row size-14 rounded-[14px] text-[32px] md:size-[72px] md:rounded-[18px] md:text-[44px]"
      />
      <div className="grid min-w-0 flex-1 basis-48 gap-1.5">
        <p
          className="text-eyebrow font-extrabold tracking-[0.1em] uppercase"
          style={{ color: areaInk(module, 'deep') }}
        >
          {t('eyebrow')}
        </p>
        <FocusedHeading className={HEADING_CLASS}>{name}</FocusedHeading>
        {count === undefined ? null : (
          <p className="text-muted-foreground text-body">
            {words('count', { count })}
            {archivedCount === undefined || archivedCount === 0 ? null : (
              <>
                {' · '}
                <Link href={archivedPath(module)} className="hover:underline">
                  {t('archivedLink', { count: archivedCount })}
                </Link>
              </>
            )}
          </p>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="max-md:w-full">{t('newMenu')}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isTypesError ? (
            <DropdownMenuItem disabled className="text-secondary h-auto font-normal">
              {t('newMenuUnavailable')}
            </DropdownMenuItem>
          ) : null}
          {isTypesLoading ? (
            <DropdownMenuItem disabled className="text-secondary h-auto font-normal">
              {t('newMenuLoading')}
            </DropdownMenuItem>
          ) : null}
          {types.map(({ key }) => (
            <DropdownMenuItem key={key} asChild>
              <Link href={newRecordPath(key)}>{wording.addType(key)}</Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={newTypePath(module)}>{t('makeOwnType')}</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
