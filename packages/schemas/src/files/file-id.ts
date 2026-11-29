import { z } from 'zod';

/** Identifies a stored file: a random UUID, never guessable (spec, D4). */
export const FileIdSchema = z.uuid().meta({ id: 'FileId' });
