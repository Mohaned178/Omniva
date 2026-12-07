import { useEffect, useState } from 'react';

/**
 * Reading direction for the whole document, so dialogs, sheets, menus and toasts (which render
 * outside the page's own container) mirror too. It restores left-to-right when the page goes.
 */
export function useDirection(): readonly [boolean, (rtl: boolean) => void] {
  const [rtl, setRtl] = useState(false);
  useEffect(() => {
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    return () => {
      document.documentElement.dir = 'ltr';
    };
  }, [rtl]);
  return [rtl, setRtl];
}
