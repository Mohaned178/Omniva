import { createRisoIcon } from './riso-icon';

/** Small glyphs and arrows: outline only, a fill behind them would only blur them. */

export const X = createRisoIcon('X', { outline: <path d="M6 6l12 12M18 6L6 18" /> });
export const Plus = createRisoIcon('Plus', { outline: <path d="M12 5v14M5 12h14" /> });
export const Minus = createRisoIcon('Minus', { outline: <path d="M5 12h14" /> });
export const Check = createRisoIcon('Check', { outline: <path d="M5 12.5l4.5 4.5L19 7.5" /> });
export const Menu = createRisoIcon('Menu', { outline: <path d="M4 6h16M4 12h16M4 18h16" /> });
export const Ellipsis = createRisoIcon('Ellipsis', {
  outline: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
});
export const ArrowLeft = createRisoIcon('ArrowLeft', {
  outline: <path d="M19 12H5M11 6l-6 6 6 6" />,
});
export const Download = createRisoIcon('Download', {
  outline: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
});
export const Upload = createRisoIcon('Upload', {
  outline: <path d="M12 16V5M7 9l5-5 5 5M5 20h14" />,
});
export const TrendingUp = createRisoIcon('TrendingUp', {
  outline: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
});
export const Activity = createRisoIcon('Activity', {
  outline: <path d="M3 12h4l3-8 4 16 3-8h4" />,
});
export const Loader = createRisoIcon('Loader', {
  outline: (
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
  ),
});
export const RefreshCw = createRisoIcon('RefreshCw', {
  outline: (
    <path d="M19.5 10A8 8 0 0 0 5.5 7.5L4 9M4 4v5h5M4.5 14a8 8 0 0 0 14 2.5L20 15M20 20v-5h-5" />
  ),
});
export const Repeat = createRisoIcon('Repeat', {
  outline: <path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3" />,
});
export const Link = createRisoIcon('Link', {
  outline: (
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
  ),
});
export const Link2 = createRisoIcon('Link2', {
  outline: <path d="M9 7H7a5 5 0 0 0 0 10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8" />,
});
export const List = createRisoIcon('List', {
  outline: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
});
export const ListChecks = createRisoIcon('ListChecks', {
  outline: <path d="M11 6h9M11 12h9M11 18h9M3.5 6l1.5 1.5L7.5 4.5M3.5 12l1.5 1.5 2.5-3M4 18h.01" />,
});
export const EyeOff = createRisoIcon('EyeOff', {
  outline: (
    <path d="M2.5 12S6 5.5 12 5.5s9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM4 4l16 16" />
  ),
});
