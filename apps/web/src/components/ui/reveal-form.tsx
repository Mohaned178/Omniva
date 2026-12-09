'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';

const FIRST_FIELD =
  'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/**
 * A form that stays out of the way until it is asked for: one quiet button, and the form opens
 * in place under it. The form is given `close`, for its Cancel and for after it has saved. Focus
 * moves into the form when it opens and back to the button when it closes.
 */
export function RevealForm({
  openLabel,
  children,
}: {
  /** What the button says: "Track a claim". */
  readonly openLabel: string;
  readonly children: (close: () => void) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  // Where focus is owed after the last change; nothing before the first, so a page load keeps it.
  const [focusOwedTo, setFocusOwedTo] = useState<'form' | 'button' | null>(null);
  const formId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && focusOwedTo === 'form') {
      form.current?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
    } else if (!isOpen && focusOwedTo === 'button') {
      button.current?.focus();
    }
  }, [isOpen, focusOwedTo]);

  function open(): void {
    setIsOpen(true);
    setFocusOwedTo('form');
  }
  function close(): void {
    setIsOpen(false);
    setFocusOwedTo('button');
  }

  return (
    <div className="grid gap-3">
      {isOpen ? null : (
        <Button
          ref={button}
          variant="outline"
          className="justify-self-start"
          aria-expanded={false}
          aria-controls={formId}
          onClick={open}
        >
          {openLabel}
        </Button>
      )}
      <div id={formId} ref={form}>
        {isOpen ? children(close) : null}
      </div>
    </div>
  );
}
