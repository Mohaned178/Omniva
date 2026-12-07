'use client';

import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * A menu of actions (Radix Dropdown Menu): opens with Enter, Space or the down arrow; the arrow
 * keys move; Esc closes it and hands focus back to the trigger.
 */
/**
 * Not modal: a modal Radix menu hides the page with aria-hidden while its links stay focusable,
 * which axe reports (aria-hidden-focus). A non-modal menu leaves the page alone; Tab or a press
 * outside closes it.
 */
export function DropdownMenu(props: ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root modal={false} {...props} />;
}
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;

export function DropdownMenuContent({
  className,
  sideOffset = 8,
  collisionPadding = 12,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          'bg-card text-card-foreground border-outline shadow-row motion-safe:animate-riso-pop',
          'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-64 overflow-y-auto rounded-xl border-2 p-2 outline-none',
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

/** An item; the highlighted one (hover or keyboard) is ink-filled, as the current nav item is. */
export function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      className={cn(
        'text-label flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 outline-none select-none',
        'data-highlighted:bg-foreground data-highlighted:text-paper-raised',
        'data-disabled:pointer-events-none data-disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}

/** A small heading over a group of items. It is a group name, not an action. */
export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      className={cn(
        'text-eyebrow text-faint-foreground flex items-center gap-2 px-3 pt-3 pb-1 uppercase',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn('bg-divider-soft -mx-2 my-2 h-0.5', className)}
      {...props}
    />
  );
}
