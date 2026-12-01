import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { CoverageController } from './coverage.controller.js';
import { CoverageLibrary } from './coverage-library.js';

/**
 * Insights & Inferred connections (ADR 0006, ADR 0008): facts computed by rules from records and
 * their Links when asked, never stored, so they can never disagree with the records.
 */
@Module({
  imports: [RecordsModule],
  controllers: [CoverageController],
  providers: [CoverageLibrary],
})
export class InsightsModule {}
