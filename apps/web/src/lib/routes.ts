import type { LifeModule } from '@omniva/schemas';

/** Where a signed-in user lands. */
export const APP_HOME_PATH = '/app';

/** Where anyone without a session is sent. */
export const SIGN_IN_PATH = '/sign-in';

/** The calendar of Events and Key dates. */
export const CALENDAR_PATH = '/app/calendar';

/** The Activity Timeline of changes in the workspace. */
export const ACTIVITY_PATH = '/app/activity';

/** Quick add: where the user captures text, a photo or a file in a moment. */
export const CAPTURE_PATH = '/app/capture';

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

/** Where a visitor signs up. */
export const SIGN_UP_PATH = '/sign-up';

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

/** Where a new record of a Type is created. */
export function newRecordPath(typeKey: string): string {
  return `/app/records/new/${encodeURIComponent(typeKey)}`;
}
