import { Module, type OnModuleInit } from '@nestjs/common';
import { ConnectionSuggestionRules } from '../records/links/connection-suggestion-rules.js';
import { RecordsWorkerModule } from '../records/records-worker.module.js';
import { BUILT_IN_CONNECTION_SUGGESTIONS } from './built-in-connection-suggestions.js';

/**
 * Life modules, worker side (ADR 0007): the packs' connection suggestion rules, for the work
 * the worker does on records, such as the digest asking which records to connect.
 */
@Module({ imports: [RecordsWorkerModule] })
export class LifeModulesWorkerModule implements OnModuleInit {
  constructor(private readonly suggestionRules: ConnectionSuggestionRules) {}

  onModuleInit(): void {
    this.suggestionRules.register(BUILT_IN_CONNECTION_SUGGESTIONS);
  }
}
