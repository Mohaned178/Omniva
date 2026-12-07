import { useSyncExternalStore } from 'react';

/** One message waiting in the corner. The text is already in the user's language. */
export interface ToastMessage {
  readonly id: number;
  readonly message: string;
  /**
   * Reverses the change the message reports. Give it only where Undo really exists (an automatic
   * change, an archive, a withdrawn cancellation, a reopened task). The same change must also be
   * undoable from What changed or Activity, because a toast goes away.
   */
  readonly onUndo?: () => void;
  /** A link to what the message is about ("Open the task"). */
  readonly link?: ToastLink;
}

export interface ToastLink {
  readonly label: string;
  readonly href: string;
}

export interface ToastOptions {
  readonly onUndo?: () => void;
  readonly link?: ToastLink;
}

const NO_TOASTS: readonly ToastMessage[] = [];

let toasts: readonly ToastMessage[] = NO_TOASTS;
let lastId = 0;
const listeners = new Set<() => void>();

function replaceToasts(next: readonly ToastMessage[]): void {
  toasts = next;
  for (const listener of listeners) listener();
}

/** Shows a message in the corner and returns its id. A plain confirmation has no `onUndo`. */
export function toast(message: string, options: ToastOptions = {}): number {
  lastId += 1;
  const shown: ToastMessage = {
    id: lastId,
    message,
    ...(options.onUndo !== undefined && { onUndo: options.onUndo }),
    ...(options.link !== undefined && { link: options.link }),
  };
  replaceToasts([...toasts, shown]);
  return shown.id;
}

export function dismissToast(id: number): void {
  replaceToasts(toasts.filter((shown) => shown.id !== id));
}

/** The messages now showing; for the Toaster, which draws them. */
export function useToastMessages(): readonly ToastMessage[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toasts,
    () => NO_TOASTS,
  );
}

/** The same two calls as the module functions, for components that prefer a hook. */
export function useToast() {
  return { toast, dismissToast };
}
