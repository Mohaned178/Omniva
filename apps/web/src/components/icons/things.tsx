import { createRisoIcon } from './riso-icon';

const CALENDAR = <rect x="4" y="5" width="16" height="15" rx="3" />;
const CALENDAR_TOPS = <path d="M4 10h16M8 3v4M16 3v4" />;

/** Objects: the things a life is kept in. */

export const Calendar = createRisoIcon('Calendar', {
  outline: (
    <>
      {CALENDAR}
      {CALENDAR_TOPS}
    </>
  ),
  fill: CALENDAR,
});
export const CalendarDays = createRisoIcon('CalendarDays', {
  outline: (
    <>
      {CALENDAR}
      {CALENDAR_TOPS}
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
    </>
  ),
  fill: CALENDAR,
});
export const Diamond = createRisoIcon('Diamond', {
  outline: <path d="M12 3l9 9-9 9-9-9z" />,
  fill: <path d="M12 3l9 9-9 9-9-9z" />,
});

const BODY = 'M5 8h14v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z';
export const Archive = createRisoIcon('Archive', {
  outline: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
    </>
  ),
  fill: <path d={BODY} />,
});

const BELL = 'M6 10a6 6 0 0 1 12 0c0 6 2 7.5 2 7.5H4S6 16 6 10z';
export const Bell = createRisoIcon('Bell', {
  outline: (
    <>
      <path d={BELL} />
      <path d="M10 21h4" />
    </>
  ),
  fill: <path d={BELL} />,
});

const SQUARES = (
  <>
    <rect x="3" y="13" width="8" height="8" rx="1.5" />
    <rect x="13" y="13" width="8" height="8" rx="1.5" />
    <rect x="8" y="3" width="8" height="8" rx="1.5" />
  </>
);
export const Boxes = createRisoIcon('Boxes', { outline: SQUARES, fill: SQUARES });

const GRID = (
  <>
    <rect x="3" y="3" width="8" height="8" rx="1.5" />
    <rect x="13" y="3" width="8" height="8" rx="1.5" />
    <rect x="3" y="13" width="8" height="8" rx="1.5" />
    <rect x="13" y="13" width="8" height="8" rx="1.5" />
  </>
);
export const LayoutGrid = createRisoIcon('LayoutGrid', { outline: GRID, fill: GRID });

const PAGE = 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z';
export const File = createRisoIcon('File', {
  outline: (
    <>
      <path d={PAGE} />
      <path d="M14 3v5h5" />
    </>
  ),
  fill: <path d={PAGE} />,
});
export const FileText = createRisoIcon('FileText', {
  outline: (
    <>
      <path d={PAGE} />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  fill: <path d={PAGE} />,
});

const EYE = 'M2.5 12S6 5.5 12 5.5s9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z';
export const Eye = createRisoIcon('Eye', {
  outline: (
    <>
      <path d={EYE} />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  fill: <path d={EYE} />,
});

const SAND = 'M8 3.5h8c0 4.5-4 6-4 8.5s4 4 4 8.5H8c0-4.5 4-6 4-8.5S8 8 8 3.5z';
export const Hourglass = createRisoIcon('Hourglass', {
  outline: (
    <path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 4 6 4 8.5s-4 4-4 8.5M16 3.5c0 4.5-4 6-4 8.5s4 4 4 8.5" />
  ),
  fill: <path d={SAND} />,
});

const HOUSE = 'M4 11l8-7 8 7v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z';
export const House = createRisoIcon('House', {
  outline: (
    <>
      <path d={HOUSE} />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  fill: <path d={HOUSE} />,
});

const TRAY = 'M3 13l3-8h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z';
export const Inbox = createRisoIcon('Inbox', {
  outline: (
    <>
      <path d={TRAY} />
      <path d="M3 13h5l1 2h6l1-2h5" />
    </>
  ),
  fill: <path d={TRAY} />,
});

const ENVELOPE = <rect x="3" y="5" width="18" height="14" rx="2" />;
export const Mail = createRisoIcon('Mail', {
  outline: (
    <>
      {ENVELOPE}
      <path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  fill: ENVELOPE,
});
export const MailWarning = createRisoIcon('MailWarning', {
  outline: (
    <>
      {ENVELOPE}
      <path d="M3.5 7l3.5 2.8M20.5 7L17 9.8M12 8.5v4M12 15.5h.01" />
    </>
  ),
  fill: ENVELOPE,
});

const CRATE = 'M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z';
export const Package = createRisoIcon('Package', {
  outline: (
    <>
      <path d={CRATE} />
      <path d="M3.8 7.7L12 12l8.2-4.3M12 12v9" />
    </>
  ),
  fill: <path d={CRATE} />,
});
export const PackageX = createRisoIcon('PackageX', {
  outline: (
    <>
      <path d={CRATE} />
      <path d="M9 11l6 6M15 11l-6 6" />
    </>
  ),
  fill: <path d={CRATE} />,
});

const AIRPLANE =
  'M12 3c1 0 1.5 1 1.5 2v5l8 5v2l-8-2v4l2 1.5V21l-3.5-1-3.5 1v-1.5l2-1.5v-4l-8 2v-2l8-5V5c0-1 .5-2 1.5-2z';
export const Plane = createRisoIcon('Plane', {
  outline: <path d={AIRPLANE} />,
  fill: <path d={AIRPLANE} />,
});

const SHAPES = (
  <>
    <circle cx="17" cy="7" r="4" />
    <rect x="3" y="13" width="8" height="8" rx="1.5" />
    <path d="M17.5 14.5l3.5 6h-7z" />
  </>
);
export const Shapes = createRisoIcon('Shapes', { outline: SHAPES, fill: SHAPES });

const PHONE = <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />;
export const Smartphone = createRisoIcon('Smartphone', {
  outline: (
    <>
      {PHONE}
      <path d="M11 18h2" />
    </>
  ),
  fill: PHONE,
});

const STUB =
  'M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z';
export const Ticket = createRisoIcon('Ticket', {
  outline: (
    <>
      <path d={STUB} />
      <path d="M14 5.5v2M14 11v2M14 16.5v2" />
    </>
  ),
  fill: <path d={STUB} />,
});

const HEAD = <circle cx="12" cy="8" r="4" />;
const SHOULDERS = 'M4.5 21c0-4 3.5-6.5 7.5-6.5s7.5 2.5 7.5 6.5z';
export const UserRound = createRisoIcon('UserRound', {
  outline: (
    <>
      {HEAD}
      <path d="M4.5 21c0-4 3.5-6.5 7.5-6.5s7.5 2.5 7.5 6.5" />
    </>
  ),
  fill: (
    <>
      {HEAD}
      <path d={SHOULDERS} />
    </>
  ),
});
export const Users = createRisoIcon('Users', {
  outline: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M15.5 4.3a3.2 3.2 0 0 1 0 6.2M18 14.8c2.2.6 3.5 2.4 3.5 5" />
    </>
  ),
  fill: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5z" />
    </>
  ),
});

const PURSE = <rect x="3" y="6" width="18" height="14" rx="3" />;
export const Wallet = createRisoIcon('Wallet', {
  outline: (
    <>
      {PURSE}
      <path d="M6 6l10-2.5a1 1 0 0 1 1.2.97V6M21 11h-4a2 2 0 0 0 0 4h4" />
    </>
  ),
  fill: PURSE,
});

const SPANNER =
  'M15 4.5a4.5 4.5 0 0 0-4.2 6.1L4.2 17.2a2 2 0 0 0 2.8 2.8l6.6-6.6A4.5 4.5 0 0 0 19.5 9l-3 3-2.7-.8-.8-2.7 3-3A4.5 4.5 0 0 0 15 4.5z';
export const Wrench = createRisoIcon('Wrench', {
  outline: <path d={SPANNER} />,
  fill: <path d={SPANNER} />,
});
