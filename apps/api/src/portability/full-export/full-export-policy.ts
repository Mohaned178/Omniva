export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;

/**
 * How long a ready export can be downloaded. A day is time enough to fetch it, and the ZIP
 * holds everything the user has, so it does not wait longer than it must (spec L137).
 */
export const FULL_EXPORT_LIFE_MS = 24 * MS_PER_HOUR;

/**
 * How long an export may stay unfinished before the user is told it failed. The job is
 * retried many times within this; past it, asking for a new export is the way on.
 */
export const FULL_EXPORT_PREPARING_LIMIT_MS = 60 * MS_PER_MINUTE;

/** How long one download link works; the web app asks for a fresh one for each download. */
export const FULL_EXPORT_LINK_LIFE_SECONDS = 300;

/** How many of the latest exports the list shows. */
export const FULL_EXPORTS_SHOWN = 20;
