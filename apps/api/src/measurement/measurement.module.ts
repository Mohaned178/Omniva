import { Module } from '@nestjs/common';
import { ProductEventsController } from './product-events.controller.js';
import { ReportedProductEvents } from './reported-product-events.js';

/**
 * Measurement, API side (spec, Measurement): the Product events only the web app sees, and
 * page views of the public website counted without cookies.
 */
@Module({
  controllers: [ProductEventsController],
  providers: [ReportedProductEvents],
})
export class MeasurementModule {}
