import { Module, type OnModuleInit } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { TypeCatalog } from '../records/type-catalog.js';
import { ASSETS_PACK } from './assets/assets-pack.js';
import { DOCUMENTS_PACK } from './documents/documents-pack.js';
import { FINANCE_PACK } from './finance/finance-pack.js';
import { HOME_PACK } from './home/home-pack.js';
import { PRODUCTIVITY_PACK } from './productivity/productivity-pack.js';
import { SOCIAL_PACK } from './social/social-pack.js';
import { SUBSCRIPTIONS_PACK } from './subscriptions/subscriptions-pack.js';
import { TRAVEL_PACK } from './travel/travel-pack.js';

/** Every life-module pack built into this release. */
const BUILT_IN_PACKS = [
  DOCUMENTS_PACK,
  ASSETS_PACK,
  SUBSCRIPTIONS_PACK,
  FINANCE_PACK,
  HOME_PACK,
  PRODUCTIVITY_PACK,
  TRAVEL_PACK,
  SOCIAL_PACK,
];

/**
 * Life modules (ADR 0006, ADR 0007): packs of Type definitions on the shared Records core,
 * not subsystems with storage of their own. Each pack plugs its Types into Records core.
 */
@Module({ imports: [RecordsModule] })
export class LifeModulesModule implements OnModuleInit {
  constructor(private readonly types: TypeCatalog) {}

  onModuleInit(): void {
    for (const pack of BUILT_IN_PACKS) this.types.registerBuiltIn(pack);
  }
}
