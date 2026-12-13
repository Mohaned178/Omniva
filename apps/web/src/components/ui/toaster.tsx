'use client';

import { X } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Toast as ToastPrimitive } from 'radix-ui';
import { dismissToast, useToastMessages } from '@/lib/toast';
import { buttonClassName } from './button-styles';

/**
 * How long a message stays, counted only while it is not hovered or focused. WCAG 2.2.1 asks for
 * enough time to read and act; ten seconds is the floor and this is a little over it.
 */
const TOAST_DURATION_MS = 12_000;

/** The key that moves focus to the messages: the only way focus gets there without the user's choice. */
const TOAST_HOTKEY = 'F8';

const CORNER_BUTTON =
  'border-outline hover:bg-muted flex size-11 shrink-0 items-center justify-center rounded-md border-2';

/**
 * Draws the messages sent with `toast()`. Mounted once, in the providers.
 *
 * Radix Toast gives the behaviour the plan asks for: the message is announced politely through a
 * `role="status"` region (`type="background"`, never assertive); the timer pauses while the pointer
 * is over a toast or focus is inside it, and while the window is in the background; the toast
 * never takes focus (the F8 hotkey only moves it when the user presses it); and Undo is a real
 * button in the Tab order.
 */
export function Toaster() {
  const t = useTranslations('toast');
  const messages = useToastMessages();

  return (
    <ToastPrimitive.Provider
      label={t('notification')}
      duration={TOAST_DURATION_MS}
      swipeDirection="right"
    >
      {messages.map(({ id, message, onUndo, link }) => (
        <ToastPrimitive.Root
          key={id}
          type="background"
          onOpenChange={(open) => {
            if (!open) dismissToast(id);
          }}
          className="bg-card text-card-foreground border-outline shadow-card motion-safe:animate-riso-pop flex items-center gap-3 rounded-2xl border-2 py-3 ps-5 pe-3 data-[swipe=end]:translate-x-(--radix-toast-swipe-end-x) data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)"
        >
          <ToastPrimitive.Description className="text-body flex-1 font-bold">
            {message}
          </ToastPrimitive.Description>
          {link !== undefined && (
            <ToastPrimitive.Action altText={link.label} asChild>
              <Link href={link.href} className={buttonClassName('outline', 'px-4')}>
                {link.label}
              </Link>
            </ToastPrimitive.Action>
          )}
          {onUndo !== undefined && (
            <ToastPrimitive.Action
              altText={t('undoMessage', { message })}
              onClick={onUndo}
              className={buttonClassName('outline', 'px-4')}
            >
              {t('undo')}
            </ToastPrimitive.Action>
          )}
          <ToastPrimitive.Close aria-label={t('dismiss')} className={CORNER_BUTTON}>
            <X aria-hidden="true" focusable="false" size={18} strokeWidth={2} />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport
        hotkey={[TOAST_HOTKEY]}
        label={t('viewport', { hotkey: TOAST_HOTKEY })}
        // Above the phone's bottom bar; in the lower corner of a larger screen.
        className="fixed inset-x-4 bottom-24 z-[60] m-0 flex print:hidden list-none flex-col gap-3 p-0 md:inset-x-auto md:end-6 md:bottom-6 md:w-[28rem]"
      />
    </ToastPrimitive.Provider>
  );
}
