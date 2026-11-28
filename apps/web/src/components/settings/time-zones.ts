/** Days are counted in UTC until the user chooses a time zone, as the API does. */
export const TIME_ZONE_UNTIL_CHOSEN = 'UTC';

/** The time zone this device is set to, as an IANA name. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Every time zone the browser knows, A to Z, with UTC and the one already chosen among them
 * even where the browser lists them under another name.
 */
export function timeZonesOffered(chosen: string | null): readonly string[] {
  const known = Intl.supportedValuesOf('timeZone');
  const extra = [TIME_ZONE_UNTIL_CHOSEN, ...(chosen === null ? [] : [chosen])];
  return [...new Set([...known, ...extra])].sort((a, b) => a.localeCompare(b));
}
