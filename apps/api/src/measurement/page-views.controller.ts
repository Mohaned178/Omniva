import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, PageViewSchema, type PageView } from '@omniva/schemas';
import type { ClientContext } from '../identity/client-context.js';
import { CurrentClient } from '../identity/current-client.decorator.js';
import { Public } from '../identity/public.decorator.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { PageViews } from './page-views.js';

/** Cookie-free analytics on the public website (spec, Measurement): who viewed is never asked. */
@Public()
@ApiTags('measurement')
@Controller('page-views')
export class PageViewsController {
  constructor(private readonly pageViews: PageViews) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'countPageView',
    summary: 'Count one view of a public page, with no cookie and nothing about the visitor',
  })
  @ApiZodBody(PageViewSchema)
  @ApiNoContentResponse({ description: 'Counted' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Not a page of the public website',
    schema: ApiErrorSchema,
  })
  async countPageView(
    @CurrentClient() client: ClientContext,
    @ZodBody(PageViewSchema) { page }: PageView,
  ): Promise<void> {
    await this.pageViews.count(page, client.clientAddress);
  }
}
