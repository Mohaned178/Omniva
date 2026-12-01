import { z } from 'zod';

/** The longest title a record can have. */
export const MAX_RECORD_TITLE_LENGTH = 200;

/** What the user calls a record, such as "Family car". */
export const RecordTitleSchema = z.string().trim().min(1).max(MAX_RECORD_TITLE_LENGTH);
