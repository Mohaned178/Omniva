import { z } from 'zod';
import { FieldKeySchema } from '../records/type-definition.js';
import { TypeKeySchema } from '../records/type-key.js';

/** The kinds of spreadsheet file an import reads. */
export const IMPORT_FORMATS = ['csv', 'xlsx'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

/** The most data rows one import reads, so one batch stays small enough to check and undo. */
export const MAX_IMPORT_ROWS = 1000;
/** The most rows a preview lists; its counts always cover every row. */
export const MAX_PREVIEW_ROWS = 100;
/** The biggest spreadsheet an import reads. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Identifies an import batch: a random UUID, never guessable (spec, D4). */
export const ImportBatchIdSchema = z.uuid().meta({ id: 'ImportBatchId' });

/** The mapping names the record's title with this instead of a field key. */
export const TITLE_TARGET = 'title';

/**
 * The mapping names the record's cycle (how often it renews) with this. It starts with a point,
 * which no field key can, so it never stands for a field.
 */
export const CYCLE_TARGET = '.cycle';

/**
 * What a spreadsheet column fills in: the record's title, its cycle, or one of the Type's
 * fields.
 */
export const ImportTargetSchema = z.union([
  z.literal(TITLE_TARGET),
  z.literal(CYCLE_TARGET),
  FieldKeySchema,
]);
export type ImportTarget = z.infer<typeof ImportTargetSchema>;

/**
 * Which column (counting from 0) fills each part of a new record. The title is required; a
 * field with no column stays empty. An Obligation's cycle may come from a column of its own,
 * which is not a field: it holds a word such as "monthly".
 */
export const ImportMappingSchema = z
  .object({
    title: z.int().min(0),
    cycle: z.int().min(0).optional(),
    fields: z.record(FieldKeySchema, z.int().min(0)),
  })
  .meta({ id: 'ImportMapping' });
export type ImportMapping = z.infer<typeof ImportMappingSchema>;

/** The JSON text of a mapping, as it travels in a query string. */
const MappingTextSchema = z.string().transform((text, context) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    context.addIssue({ code: 'custom', message: 'The mapping is not JSON' });
    return z.NEVER;
  }
});

/**
 * What a preview says about its body, which is the spreadsheet's raw bytes: the Type to import
 * into, the kind of file and, once the user has matched columns, the mapping. Without one,
 * Omniva suggests it from the column headings.
 */
export const PreviewImportQuerySchema = z.object({
  typeKey: TypeKeySchema,
  format: z.enum(IMPORT_FORMATS),
  mapping: MappingTextSchema.pipe(ImportMappingSchema).optional(),
});
export type PreviewImportQuery = z.infer<typeof PreviewImportQuerySchema>;

/** An import is a preview that also names the key making it happen once however often it is sent. */
export const RunImportQuerySchema = z.object({
  typeKey: TypeKeySchema,
  format: z.enum(IMPORT_FORMATS),
  mapping: MappingTextSchema.pipe(ImportMappingSchema),
  idempotencyKey: z.uuid(),
});
export type RunImportQuery = z.infer<typeof RunImportQuerySchema>;

/** One column of the file, and what Omniva suggests it fills in; null when nothing fits. */
export const ImportColumnSchema = z
  .object({
    index: z.int().min(0),
    heading: z.string(),
    suggestedTarget: ImportTargetSchema.nullable(),
  })
  .meta({ id: 'ImportColumn' });
export type ImportColumn = z.infer<typeof ImportColumnSchema>;

/** Why a cell cannot be imported. It never repeats what the cell held (CODING_STANDARDS §7). */
export const IMPORT_PROBLEMS = [
  'missing',
  'too_long',
  'not_a_number',
  'not_a_date',
  'looks_like_a_typo',
  'too_many_decimals',
  'not_a_cycle',
  'invalid',
] as const;
export type ImportProblem = (typeof IMPORT_PROBLEMS)[number];

export const ImportRowProblemSchema = z
  .object({ target: ImportTargetSchema, problem: z.enum(IMPORT_PROBLEMS) })
  .meta({ id: 'ImportRowProblem' });
export type ImportRowProblem = z.infer<typeof ImportRowProblemSchema>;

/** One data row of the file as it would be imported; a row with a problem is skipped. */
export const ImportRowSchema = z
  .object({
    /** The row's number in the file, counting the heading row as 1. */
    rowNumber: z.int().min(2),
    title: z.string().nullable(),
    problems: z.array(ImportRowProblemSchema),
  })
  .meta({ id: 'ImportRow' });
export type ImportRow = z.infer<typeof ImportRowSchema>;

/** What a file would import, before anything is saved. */
export const ImportPreviewSchema = z
  .object({
    columns: z.array(ImportColumnSchema),
    /** The mapping the rows below were checked with: the one sent, or the suggested one. */
    mapping: ImportMappingSchema.nullable(),
    rows: z.array(ImportRowSchema),
    rowCount: z.int().min(0),
    readyCount: z.int().min(0),
    skippedCount: z.int().min(0),
  })
  .meta({ id: 'ImportPreview' });
export type ImportPreview = z.infer<typeof ImportPreviewSchema>;

/** The records one import made, kept together so they can be undone together. */
export const ImportBatchSchema = z
  .object({
    id: ImportBatchIdSchema,
    typeKey: TypeKeySchema,
    recordCount: z.int().min(0),
    skippedCount: z.int().min(0),
    importedAt: z.iso.datetime(),
    isUndone: z.boolean(),
  })
  .meta({ id: 'ImportBatch' });
export type ImportBatch = z.infer<typeof ImportBatchSchema>;
