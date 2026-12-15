'use client';

import type { LifeModule, TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { type ComponentProps, type ReactElement, useId } from 'react';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AreaMark } from '@/components/ui/area-mark';
import { APP_MODULES } from '@/lib/modules';
import { CAPTURE_PATH, newRecordPath, newTypePath } from '@/lib/routes';

interface AreaTypes {
  readonly module: LifeModule;
  readonly types: readonly TypeDefinition[];
}

/** The Types grouped by the area they live in: the app's areas in navigation order, then any other. */
function groupByArea(types: readonly TypeDefinition[]): readonly AreaTypes[] {
  const byModule = new Map<LifeModule, TypeDefinition[]>();
  for (const type of types) {
    byModule.set(type.homeModule, [...(byModule.get(type.homeModule) ?? []), type]);
  }
  const position = (module: LifeModule) => {
    const index = APP_MODULES.indexOf(module);
    return index === -1 ? APP_MODULES.length : index;
  };
  return [...byModule]
    .map(([module, inModule]) => ({ module, types: inModule }))
    .sort((a, b) => position(a.module) - position(b.module));
}

/**
 * The Add menu: "Quick add" (to the Inbox) and "New record", which lists the Types by area,
 * leaving out the ones Omniva makes records of itself, such as a disposal. The
 * caller supplies the button that opens it as `children` (the sidebar's teal Add button, the
 * phone bar's centre slot); it must be a single element that accepts a ref and press events.
 * The menu opens with Enter, Space or the down arrow, the arrow keys move, Esc closes it and
 * focus returns to the button.
 */
export function AddMenu({
  children,
  side,
  align = 'start',
  sideOffset,
}: {
  readonly children: ReactElement;
  readonly side?: ComponentProps<typeof DropdownMenuContent>['side'];
  readonly align?: ComponentProps<typeof DropdownMenuContent>['align'];
  /** The gap to the button, for a button inside a bar the menu should clear. */
  readonly sideOffset?: number;
}) {
  const t = useTranslations('addMenu');
  const types = useTypes();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} sideOffset={sideOffset}>
        <DropdownMenuItem asChild>
          <Link href={CAPTURE_PATH}>
            <span className="flex flex-col">
              <span>{t('quickAdd')}</span>
              <span className="text-secondary font-normal">{t('quickAddHint')}</span>
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('newRecord')}</DropdownMenuLabel>
        {types.isError && <MenuNote>{t('unavailable')}</MenuNote>}
        {types.isPending && <MenuNote>{t('loading')}</MenuNote>}
        {types.data !== undefined &&
          groupByArea(types.data.filter(({ isMadeByOmniva }) => isMadeByOmniva !== true)).map(
            ({ module, types: areaTypes }) => (
              <AreaGroup key={module} module={module} types={areaTypes} />
            ),
          )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={newTypePath()}>{t('makeOwnType')}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A line of plain text in the menu: a disabled item, so the menu keeps only items and groups. */
function MenuNote({ children }: { readonly children: string }) {
  return (
    <DropdownMenuItem disabled className="text-secondary h-auto font-normal">
      {children}
    </DropdownMenuItem>
  );
}

function AreaGroup({ module, types }: AreaTypes) {
  const modules = useTranslations('modules');
  const wording = useTypeWording();
  const labelId = useId();
  return (
    <DropdownMenuGroup aria-labelledby={labelId}>
      <DropdownMenuLabel id={labelId}>
        <AreaMark module={module} />
        {modules(module)}
      </DropdownMenuLabel>
      {types.map((type) => (
        <DropdownMenuItem key={type.key} asChild>
          <Link href={newRecordPath(type.key)}>{wording.newType(type.key)}</Link>
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}
