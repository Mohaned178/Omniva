import type { TypeDefinition } from '@omniva/schemas';
import { PERSON_BLOCK, PERSON_HOME_MODULE, PERSON_TYPE_KEY } from '../../records/person-type.js';

/** Someone in the user's life, including the automatic "Me". */
const PERSON: TypeDefinition = {
  key: PERSON_TYPE_KEY,
  block: PERSON_BLOCK,
  homeModule: PERSON_HOME_MODULE,
  fields: [
    { key: 'relationship', kind: 'text' },
    { key: 'email', kind: 'text' },
    { key: 'phone', kind: 'text' },
    { key: 'birthday', kind: 'date' },
  ],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

/** Social & Relationships (minimal): the built-in Types whose home it is (ADR 0007). */
export const SOCIAL_PACK: readonly TypeDefinition[] = [PERSON];
