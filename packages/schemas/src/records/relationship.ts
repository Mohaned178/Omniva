import { RELATIONSHIPS } from '@omniva/domain-types';
import { z } from 'zod';

/** The named kind of a Link between two records (GLOSSARY.md, Relationship). */
export const RelationshipSchema = z.enum(RELATIONSHIPS).meta({ id: 'Relationship' });
