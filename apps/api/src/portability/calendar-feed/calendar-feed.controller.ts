import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, CalendarFeedTokenSchema } from '@omniva/schemas';
import { Public } from '../../identity/public.decorator.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { PublishedCalendarFeed } from './published-calendar-feed.js';

const TOKEN_PARAM = 'token';

/**
 * The feed a calendar app subscribes to. It has no session: the secret in the link is the whole
 * of its access (spec, D3), and a link that was never made answers as one that was turned off.
 */
@ApiTags('calendar-feed')
@Controller('calendar-feed')
export class CalendarFeedController {
  constructor(private readonly feed: PublishedCalendarFeed) {}

  @Get(`:${TOKEN_PARAM}`)
  @Public()
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({
    operationId: 'readCalendarFeed',
    summary: 'The workspace’s Key dates and Events as an iCalendar feed, by its secret link',
  })
  @ApiSchemaParam(TOKEN_PARAM, CalendarFeedTokenSchema)
  @ApiProduces('text/calendar')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The feed',
    content: { 'text/calendar': { schema: { type: 'string' } } },
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No feed has this link, or it was turned off or replaced',
    schema: ApiErrorSchema,
  })
  async readCalendarFeed(@Param(TOKEN_PARAM) token: string): Promise<string> {
    return this.feed.textOf(token);
  }
}
