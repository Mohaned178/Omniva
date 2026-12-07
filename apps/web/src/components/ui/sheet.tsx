'use client';

import { Dialog as SheetPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { DialogCloseButton, DialogOverlay } from './dialog';

/**
 * A sheet is a dialog that slides in from an edge: from the bottom on a phone, from the end side
 * on a larger screen (the phone "More" panel and side panels). Focus, Esc and focus return come
 * from Radix Dialog, the same as the dialog.
 */
export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;

export function SheetContent({
  className,
  children,
  ...props
}: ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal>
      <DialogOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'bg-card text-card-foreground border-outline shadow-card fixed z-50 flex flex-col gap-4 overflow-y-auto border-2 p-6 outline-none',
          // Phone: a panel along the bottom edge, clear of the home indicator.
          'animate-riso-sheet-up inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl border-b-0 pb-[max(1.5rem,env(safe-area-inset-bottom))]',
          // Tablet and up: a panel along the end edge, as tall as the screen.
          'md:animate-riso-sheet-end rtl:md:animate-riso-sheet-end-rtl md:inset-x-auto md:inset-y-0 md:end-0 md:max-h-none md:w-96 md:max-w-[calc(100%-2rem)] md:rounded-none md:rounded-s-2xl md:border-e-0 md:border-b-2 md:pb-6',
          'motion-reduce:animate-none',
          className,
        )}
        {...props}
      >
        {children}
        <DialogCloseButton />
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5 pe-12', className)}
      {...props}
    />
  );
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('font-display text-card-title', className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-muted-foreground text-body', className)}
      {...props}
    />
  );
}
