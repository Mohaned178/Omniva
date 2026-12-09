'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * A page heading that takes focus when it appears, so screen-reader users hear that the
 * screen changed without a navigation.
 */
export function FocusedHeading({
  children,
  className,
}: {
  readonly children: ReactNode;
  /** Replaces the default size, for a page whose title is set larger or smaller. */
  readonly className?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className={cn('text-4xl font-extrabold outline-none sm:text-5xl', className)}
    >
      {children}
    </h1>
  );
}
