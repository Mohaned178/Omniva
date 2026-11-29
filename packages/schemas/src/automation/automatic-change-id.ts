import { z } from 'zod';

/** Identifies an automatic change Omniva made (GLOSSARY.md, Automatic change): a random UUID. */
export const AutomaticChangeIdSchema = z.uuid().meta({ id: 'AutomaticChangeId' });
