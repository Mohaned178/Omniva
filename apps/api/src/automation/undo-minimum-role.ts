import type { MemberRole } from '@omniva/schemas';

/**
 * The least role that may undo an automatic change: undoing changes the record. The timeline
 * offers the undo only to members with it, so no one is shown a control that refuses them.
 */
export const UNDO_MINIMUM_ROLE: MemberRole = 'editor';
