'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * A dialog: a card over the page that traps focus, closes on Esc, and hands focus back to
 * whatever opened it (Radix Dialog). Use it for a decision or a short task, not for reading.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/** The dimmed paper behind a dialog or sheet. Shared with the sheet. */
export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'bg-foreground/40 animate-riso-fade motion-reduce:animate-none fixed inset-0 z-50',
        className,
      )}
      {...props}
    />
  );
}

/** The corner button that closes a dialog or sheet: labelled, and 44px square. */
export function DialogCloseButton({ className }: { readonly className?: string }) {
  const t = useTranslations('dialog');
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      aria-label={t('close')}
      className={cn(
        'border-outline bg-card hover:bg-muted absolute end-3 top-3 flex size-11 items-center justify-center rounded-md border-2',
        className,
      )}
    >
      <X aria-hidden="true" focusable="false" size={20} strokeWidth={2} />
    </DialogPrimitive.Close>
  );
}

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          'bg-card text-card-foreground border-outline shadow-card animate-riso-pop motion-reduce:animate-none',
          // inset-0 with auto margins centres the card in either reading direction.
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col gap-4 overflow-y-auto rounded-2xl border-2 p-6 outline-none',
          className,
        )}
        {...props}
      >
        {children}
        <DialogCloseButton />
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-1.5 pe-12', className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('flex flex-col-reverse gap-3 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('font-display text-card-title', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-body', className)}
      {...props}
    />
  );
}
