import type { TypeDefinition } from '@omniva/schemas';
import { ASSETS_PACK } from './assets/assets-pack.js';
import { DOCUMENTS_PACK } from './documents/documents-pack.js';
import { FINANCE_PACK } from './finance/finance-pack.js';
import { HOME_PACK } from './home/home-pack.js';
import { PRODUCTIVITY_PACK } from './productivity/productivity-pack.js';
import { SOCIAL_PACK } from './social/social-pack.js';
import { SUBSCRIPTIONS_PACK } from './subscriptions/subscriptions-pack.js';
import { TRAVEL_PACK } from './travel/travel-pack.js';

/** Every life-module pack built into this release. */
export const BUILT_IN_PACKS: readonly (readonly TypeDefinition[])[] = [
  DOCUMENTS_PACK,
  ASSETS_PACK,
  SUBSCRIPTIONS_PACK,
  FINANCE_PACK,
  HOME_PACK,
  PRODUCTIVITY_PACK,
  TRAVEL_PACK,
  SOCIAL_PACK,
];

/** A built-in Type's definition, for a part of Omniva that runs without the Type catalog. */
export function builtInTypeDefinition(typeKey: string): TypeDefinition | undefined {
  return BUILT_IN_PACKS.flat().find(({ key }) => key === typeKey);
}
