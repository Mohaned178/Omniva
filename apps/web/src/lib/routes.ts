import type { LifeModule } from '@omniva/schemas';

/** Where a signed-in user lands. */
export const APP_HOME_PATH = '/app';

/** Where anyone without a session is sent. */
export const SIGN_IN_PATH = '/sign-in';

/** The search parameter that says which page to open once signed in. */
const SIGN_IN_RETURN_PARAM = 'next';

/** A host no real address uses, only there so a relative path can be parsed and compared. */
const PLACEHOLDER_ORIGIN = 'http://omniva.invalid';

/** Sign-in that brings the user back to `path` (a path of this site) once they are signed in. */
export function signInPathReturningTo(path: string): string {
  return `${SIGN_IN_PATH}?${SIGN_IN_RETURN_PARAM}=${encodeURIComponent(path)}`;
}

/**
 * The page sign-in was asked to return to, from the page's search string. Only a path of this
 * site counts: anything that could leave it ("//host", "/\\host", an absolute URL) is ignored, so
 * the parameter cannot send someone to another site.
 */
export function returnPathFrom(search: string): string | undefined {
  const value = new URLSearchParams(search).get(SIGN_IN_RETURN_PARAM);
  if (value === null || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return undefined;
  }
  const target = new URL(value, PLACEHOLDER_ORIGIN);
  return target.origin === PLACEHOLDER_ORIGIN
    ? `${target.pathname}${target.search}${target.hash}`
    : undefined;
}

/** The calendar of Events and Key dates. */
export const CALENDAR_PATH = '/app/calendar';

/** The first session: a new user's guided first visit, ending on the Overview. */
export const FIRST_SESSION_PATH = '/app/welcome';

/** Bringing a spreadsheet in as records, as one batch that can be undone. */
export const IMPORT_PATH = '/app/import';

/** The Activity Timeline of changes in the workspace. */
export const ACTIVITY_PATH = '/app/activity';

/** Quick add: where the user captures text, a photo or a file in a moment. */
export const CAPTURE_PATH = '/app/capture';

/** The latest digest, with each entry to act on. */
export const DIGEST_PATH = '/app/digest';

/** The Inbox: the captures waiting to be sorted. */
export const INBOX_PATH = '/app/inbox';

/** The search parameter that tells a new record's page which Capture it sorts. */
export const SORTED_CAPTURE_PARAM = 'capture';

/** A new record of a Type, made by sorting a Capture. */
export function newRecordFromCapturePath(typeKey: string, captureId: string): string {
  return `${newRecordPath(typeKey)}?${SORTED_CAPTURE_PARAM}=${encodeURIComponent(captureId)}`;
}

/** Everything the user is committed to on a cycle, with what it comes to. */
export const RECURRING_PATH = '/app/recurring';

/** When the user is notified, and whether their email gets through. */
export const SETTINGS_PATH = '/app/settings';

/** Where Settings opens on the calendar feed, which the Calendar page leads to. */
export const CALENDAR_FEED_PATH = `${SETTINGS_PATH}#calendar-feed`;

/** What anyone sees once their account is deleted: a public page, since they have no session. */
export const ACCOUNT_DELETED_PATH = '/account-deleted';

/** Where a visitor signs up. */
export const SIGN_UP_PATH = '/sign-up';

/** The public page that explains how Omniva works. */
export const HOW_IT_WORKS_PATH = '/how-it-works';

/** The search parameter that preselects the area of a new custom Type. */
export const NEW_TYPE_AREA_PARAM = 'area';

/** Making a custom Type of the user's own, in an area when one is given. */
export function newTypePath(area?: LifeModule): string {
  return area === undefined
    ? '/app/types/new'
    : `/app/types/new?${NEW_TYPE_AREA_PARAM}=${encodeURIComponent(area)}`;
}

/** A module's list: the records whose home it is. */
export function modulePath(module: LifeModule): string {
  return `/app/${module}`;
}

/** The records put away from a module. */
export function archivedPath(module: LifeModule): string {
  return `${modulePath(module)}/archived`;
}

/** A record's own page. */
export function recordPath(recordId: string): string {
  return `/app/records/${encodeURIComponent(recordId)}`;
}

/** The search parameter that tells a new record's page a link the user confirmed failed. */
export const UNMADE_LINKS_PARAM = 'unmadeLinks';

/** A new record's page, saying that a link the user confirmed could not be made. */
export function recordPathWithUnmadeLinks(recordId: string): string {
  return `${recordPath(recordId)}?${UNMADE_LINKS_PARAM}=1`;
}

/** Where a record is edited. */
export function editRecordPath(recordId: string): string {
  return `${recordPath(recordId)}/edit`;
}

/** The search parameter that names the Plan a new record is to be part of ("Add a booking"). */
export const PART_OF_PARAM = 'partOf';

/** Where a new record is created as part of a Plan, such as a Booking of a Trip. */
export function newPartOfRecordPath(typeKey: string, planId: string): string {
  return `${newRecordPath(typeKey)}?${PART_OF_PARAM}=${encodeURIComponent(planId)}`;
}

/** Where a new record of a Type is created. */
export function newRecordPath(typeKey: string): string {
  return `/app/records/new/${encodeURIComponent(typeKey)}`;
}

/** The search parameter that holds the words of a search. */
export const SEARCH_TEXT_PARAM = 'q';
const SEARCH_TYPE_PARAM = 'typeKey';
const SEARCH_TAG_PARAM = 'tag';

/** Finding records and Captures; with a query it shows what was found. */
export const SEARCH_PATH = '/app/search';

/** A search page asking one question, which a smart view keeps and runs again. */
export function searchPath(query: {
  readonly q: string;
  readonly typeKey?: string | undefined;
  readonly tag?: string | undefined;
}): string {
  const params = new URLSearchParams({ [SEARCH_TEXT_PARAM]: query.q });
  if (query.typeKey !== undefined) params.set(SEARCH_TYPE_PARAM, query.typeKey);
  if (query.tag !== undefined) params.set(SEARCH_TAG_PARAM, query.tag);
  return `${SEARCH_PATH}?${params.toString()}`;
}

/** Where someone who forgot their password asks for a reset link. */
export const FORGOT_PASSWORD_PATH = '/forgot-password';
