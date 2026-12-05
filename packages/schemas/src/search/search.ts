import { z } from 'zod';
import { CaptureIdSchema } from '../capture/capture.js';
import { StoredFileSchema } from '../files/stored-file.js';
import { LinkedRecordSchema } from '../records/link.js';
import { LifeModuleSchema } from '../records/life-module.js';
import { TagFilterSchema } from '../records/record-tags.js';
import { RecordIdSchema } from '../records/record-id.js';
import { TypeKeySchema } from '../records/type-key.js';

export const MAX_SEARCH_TEXT_LENGTH = 200;

/**
 * What a search asks: some words, optionally narrowed to one Type or one tag. A smart view
 * keeps exactly this, so the endpoint and the saved view share one parser.
 */
export const SearchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(MAX_SEARCH_TEXT_LENGTH),
    typeKey: TypeKeySchema.optional(),
    tag: TagFilterSchema.optional(),
  })
  .meta({ id: 'SearchQuery' });
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

/** A record found, with what is attached to it: its files and the records it is linked to. */
export const RecordHitSchema = z
  .object({
    kind: z.literal('record'),
    recordId: RecordIdSchema,
    title: z.string(),
    typeKey: TypeKeySchema,
    homeModule: LifeModuleSchema,
    isArchived: z.boolean(),
    tags: z.array(z.string()),
    files: z.array(StoredFileSchema),
    links: z.array(LinkedRecordSchema),
  })
  .meta({ id: 'RecordHit' });

/** A Capture found while it waits in the Inbox; once sorted, the record it became is found instead (ADR 0005). */
export const CaptureHitSchema = z
  .object({
    kind: z.literal('capture'),
    captureId: CaptureIdSchema,
    text: z.string().nullable(),
    emailSubject: z.string().nullable(),
    files: z.array(StoredFileSchema),
    capturedAt: z.iso.datetime(),
  })
  .meta({ id: 'CaptureHit' });

export const SearchHitSchema = z
  .discriminatedUnion('kind', [RecordHitSchema, CaptureHitSchema])
  .meta({ id: 'SearchHit' });
export type SearchHit = z.infer<typeof SearchHitSchema>;

export const SearchResultsSchema = z
  .object({ hits: z.array(SearchHitSchema) })
  .meta({ id: 'SearchResults' });
export type SearchResults = z.infer<typeof SearchResultsSchema>;

export const SmartViewIdSchema = z.uuid().meta({ id: 'SmartViewId' });

const MAX_SMART_VIEW_NAME_LENGTH = 60;
export const SmartViewNameSchema = z.string().trim().min(1).max(MAX_SMART_VIEW_NAME_LENGTH);

/** A saved search of a member's own, run again by name (GLOSSARY.md, Smart view). */
export const SmartViewSchema = z
  .object({
    id: SmartViewIdSchema,
    name: SmartViewNameSchema,
    query: SearchQuerySchema,
  })
  .meta({ id: 'SmartView' });
export type SmartView = z.infer<typeof SmartViewSchema>;

export const SmartViewsSchema = z
  .object({ views: z.array(SmartViewSchema) })
  .meta({ id: 'SmartViews' });
export type SmartViews = z.infer<typeof SmartViewsSchema>;

export const SaveSmartViewRequestSchema = z
  .object({ name: SmartViewNameSchema, query: SearchQuerySchema })
  .meta({ id: 'SaveSmartViewRequest' });
export type SaveSmartViewRequest = z.infer<typeof SaveSmartViewRequestSchema>;
