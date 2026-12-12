'use client';

import { useEffect } from 'react';

/** Tells the print styles which address to put before a link's path, so printed links are absolute. */
export function PrintOrigin() {
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--print-origin',
      JSON.stringify(window.location.origin),
    );
  }, []);
  return null;
}
