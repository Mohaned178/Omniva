/**
 * In plain language, what leaves Omniva when the feed is on (spec L138). It makes no claim of
 * encryption: the feed is plain text that any calendar app can read (CODING_STANDARDS §7).
 */
export const CALENDAR_FEED_NOTICE =
  'When the calendar feed is on, your dates and events leave Omniva: anyone who has the link can read them, ' +
  'and the calendar app you give it to, and the company behind that app, keep a copy. ' +
  'With minimal titles it shows only the date and whether it is an event or an important date, never a name from your records. ' +
  'With full titles it shows each record’s title. ' +
  'Turn the feed off, or make a new link, and the old link stops working at once; copies your calendar app already holds are not taken back.';
