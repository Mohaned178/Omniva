import { Module, type OnModuleInit } from '@nestjs/common';
import { ConnectionSuggestionRules } from '../records/links/connection-suggestion-rules.js';
import { RecordsModule } from '../records/records.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { TypeCatalog } from '../records/type-catalog.js';
import { ASSETS_CONNECTION_SUGGESTIONS } from './assets/assets-connection-suggestions.js';
import { ASSETS_PACK } from './assets/assets-pack.js';
import { ClaimLibrary } from './assets/claim-library.js';
import { DisposalController } from './assets/disposal.controller.js';
import { DisposalLibrary } from './assets/disposal-library.js';
import { ItemRecords } from './assets/item-records.js';
import { MaintenanceLibrary } from './assets/maintenance-library.js';
import { UpkeepController } from './assets/upkeep.controller.js';
import { WarrantyController } from './assets/warranty.controller.js';
import { WarrantyLibrary } from './assets/warranty-library.js';
import { DocumentLibrary } from './documents/document-library.js';
import { DocumentsController } from './documents/documents.controller.js';
import { DOCUMENTS_CONNECTION_SUGGESTIONS } from './documents/documents-connection-suggestions.js';
import { DOCUMENTS_PACK } from './documents/documents-pack.js';
import { CostLibrary } from './finance/cost-library.js';
import { CostsController } from './finance/costs.controller.js';
import { FINANCE_CONNECTION_SUGGESTIONS } from './finance/finance-connection-suggestions.js';
import { FINANCE_PACK } from './finance/finance-pack.js';
import { MainCurrencyRates } from './finance/main-currency-rates.js';
import { HOME_CONNECTION_SUGGESTIONS } from './home/home-connection-suggestions.js';
import { HOME_PACK } from './home/home-pack.js';
import { PRODUCTIVITY_PACK } from './productivity/productivity-pack.js';
import { TaskLibrary } from './productivity/task-library.js';
import { TasksController } from './productivity/tasks.controller.js';
import { SOCIAL_PACK } from './social/social-pack.js';
import { CancellationController } from './subscriptions/cancellation.controller.js';
import { CancellationLibrary } from './subscriptions/cancellation-library.js';
import { ChecklistLibrary } from './subscriptions/checklist-library.js';
import { PriceHistoryController } from './subscriptions/price-history.controller.js';
import { PriceHistoryLibrary } from './subscriptions/price-history-library.js';
import { RecurringLibrary } from './subscriptions/recurring-library.js';
import { SubscriptionsController } from './subscriptions/subscriptions.controller.js';
import { SUBSCRIPTIONS_CONNECTION_SUGGESTIONS } from './subscriptions/subscriptions-connection-suggestions.js';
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

/** The connection suggestion rules each pack brings for the records created in it (spec G80). */
const BUILT_IN_CONNECTION_SUGGESTIONS = [
  ...ASSETS_CONNECTION_SUGGESTIONS,
  ...DOCUMENTS_CONNECTION_SUGGESTIONS,
  ...FINANCE_CONNECTION_SUGGESTIONS,
  ...HOME_CONNECTION_SUGGESTIONS,
  ...SUBSCRIPTIONS_CONNECTION_SUGGESTIONS,
];

/**
 * Life modules (ADR 0006, ADR 0007): packs of Type definitions on the shared Records core,
 * not subsystems with storage of their own. Each pack plugs its Types into Records core.
 */
@Module({
  imports: [RecordsModule, RemindersModule, WorkspacesModule],
  controllers: [
    CancellationController,
    CostsController,
    DisposalController,
    DocumentsController,
    PriceHistoryController,
    SubscriptionsController,
    TasksController,
    UpkeepController,
    WarrantyController,
  ],
  providers: [
    CancellationLibrary,
    ChecklistLibrary,
    ClaimLibrary,
    CostLibrary,
    DisposalLibrary,
    DocumentLibrary,
    ItemRecords,
    MaintenanceLibrary,
    MainCurrencyRates,
    PriceHistoryLibrary,
    RecurringLibrary,
    TaskLibrary,
    WarrantyLibrary,
  ],
})
export class LifeModulesModule implements OnModuleInit {
  constructor(
    private readonly types: TypeCatalog,
    private readonly suggestionRules: ConnectionSuggestionRules,
  ) {}

  onModuleInit(): void {
    for (const pack of BUILT_IN_PACKS) this.types.registerBuiltIn(pack);
    this.suggestionRules.register(BUILT_IN_CONNECTION_SUGGESTIONS);
  }
}
