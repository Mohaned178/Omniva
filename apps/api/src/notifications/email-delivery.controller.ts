import { Controller, Get, Header, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  EmailDeliverySchema,
  TestNotificationResultSchema,
  type EmailDelivery,
  type TestNotificationResult,
} from '@omniva/schemas';
import type { SignedInUser } from '../identity/authentication.js';
import { CurrentUser } from '../identity/current-user.decorator.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { DeliveryProblems } from './delivery-problems.js';
import { TestNotifications } from './test-notifications.js';

/** Whether Omniva's emails reach the signed-in user, and a test notification to find out. */
@ApiTags('notifications')
@Controller('email-delivery')
export class EmailDeliveryController {
  constructor(
    private readonly problems: DeliveryProblems,
    private readonly testNotifications: TestNotifications,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getEmailDelivery',
    summary: 'Whether emails to the signed-in user’s address are getting through',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'How emails fare',
    schema: EmailDeliverySchema,
  })
  async getEmailDelivery(@CurrentUser() user: SignedInUser): Promise<EmailDelivery> {
    const problem = await this.problems.problemOf({ userId: user.userId, address: user.email });
    return {
      address: user.email,
      problem:
        problem === undefined ? null : { kind: problem.kind, since: problem.since.toISOString() },
    };
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'sendTestNotification',
    summary: 'Email the signed-in user a test notification now',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'Whether the mail server took it',
    schema: TestNotificationResultSchema,
  })
  async sendTestNotification(@CurrentUser() user: SignedInUser): Promise<TestNotificationResult> {
    return this.testNotifications.send(user);
  }
}
