import { createRisoIcon } from './riso-icon';

const DISC = <circle cx="12" cy="12" r="9" />;

/** Rounds: statuses and the things drawn on a face. */

export const Circle = createRisoIcon('Circle', { outline: DISC, fill: DISC });
export const CircleDot = createRisoIcon('CircleDot', {
  outline: (
    <>
      {DISC}
      <path d="M12 12h.01" strokeWidth={5} />
    </>
  ),
  fill: DISC,
});
export const CircleDashed = createRisoIcon('CircleDashed', {
  outline: <circle cx="12" cy="12" r="9" strokeDasharray="2.5 3.1" />,
  fill: DISC,
});
export const CircleOff = createRisoIcon('CircleOff', {
  outline: (
    <>
      {DISC}
      <path d="M5.6 5.6l12.8 12.8" />
    </>
  ),
  fill: DISC,
});
export const CircleSlash = createRisoIcon('CircleSlash', {
  outline: (
    <>
      {DISC}
      <path d="M8.5 15.5l7-7" />
    </>
  ),
  fill: DISC,
});
export const CircleAlert = createRisoIcon('CircleAlert', {
  outline: (
    <>
      {DISC}
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </>
  ),
  fill: DISC,
});
export const CircleHelp = createRisoIcon('CircleHelp', {
  outline: (
    <>
      {DISC}
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
    </>
  ),
  fill: DISC,
});
export const BadgeCheck = createRisoIcon('BadgeCheck', {
  outline: (
    <>
      {DISC}
      <path d="M8 12.5l3 3 5-6" />
    </>
  ),
  fill: DISC,
});
export const Clock = createRisoIcon('Clock', {
  outline: (
    <>
      {DISC}
      <path d="M12 7v5l3 2" />
    </>
  ),
  fill: DISC,
});
export const History = createRisoIcon('History', {
  outline: <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5M3.5 4v4.5H8M12 8v4l3 2" />,
  fill: <circle cx="12" cy="12" r="8.5" />,
});
export const Compass = createRisoIcon('Compass', {
  outline: (
    <>
      {DISC}
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  fill: DISC,
});
export const Globe = createRisoIcon('Globe', {
  outline: (
    <>
      {DISC}
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
  fill: DISC,
});
export const Search = createRisoIcon('Search', {
  outline: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </>
  ),
  fill: <circle cx="10.5" cy="10.5" r="6.5" />,
});
export const Settings = createRisoIcon('Settings', {
  outline: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  ),
  fill: <circle cx="12" cy="12" r="3.5" />,
});
