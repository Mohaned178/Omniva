import { cn } from '@/lib/utils';

/** The current destination takes the teal tint; the others a quiet hover. */
export function navCurrentClassName(current: boolean): string {
  return current ? 'bg-primary-tint' : 'hover:bg-muted';
}

/**
 * How one main item looks. Below the medium width it is a slot of the phone bar: a 75px-wide
 * column with the icon over an 11px label (Figma "Phone bottom bar"). From the medium width up it
 * is a row of the sidebar: icon and bold 14px label. The current item takes the teal tint in both.
 */
export function navItemClassName(current: boolean): string {
  return cn(
    'text-foreground flex w-full items-center rounded-md text-center transition-colors',
    // Phone slot
    'h-12.25 flex-col justify-center gap-[3px] py-1 text-[11px] leading-4 font-normal',
    // Sidebar row
    'md:h-auto md:flex-row md:justify-start md:gap-2.5 md:rounded-[10px] md:px-2.5 md:py-2 md:[@media(max-height:899px)]:py-1 md:[@media(max-height:799px)]:py-[3px] md:text-start md:text-label md:font-bold',
    navCurrentClassName(current),
  );
}

/** The icon: 22px in the phone bar, 20px in the sidebar. */
export const NAV_ICON_SIZE = 'size-5.5 md:size-5';
