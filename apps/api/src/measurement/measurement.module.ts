import { Module } from '@nestjs/common';
import { PageViews } from './page-views.js';
import { PageViewsController } from './page-views.controller.js';
import { ProductEventsController } from './product-events.controller.js';
import { ReportedProductEvents } from './reported-product-events.js';

/**
 * Measurement, API side (spec, Measurement): the Product events only the web app sees, and
 * page views of the public website counted without cookies.
 */
@Module({
  controllers: [ProductEventsController, PageViewsController],
  providers: [ReportedProductEvents, PageViews],
})
export class MeasurementModule {}
