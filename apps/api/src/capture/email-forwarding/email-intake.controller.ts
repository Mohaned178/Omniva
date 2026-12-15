import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, InboundEmailSchema, type InboundEmail } from '@omniva/schemas';
import { fileSizeLimitBytes } from '../../files/file-size-limit.js';
import type { EmailAttachment } from '../../files/inbound-files.js';
import { ProviderWebhook } from '../../identity/provider-webhook.decorator.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { EmailForwardingOnGuard } from './email-forwarding-on.guard.js';
import { EmailIntakeRateGuard } from './email-intake-rate.guard.js';
import { EmailIntake } from './email-intake.js';

const BYTES_PER_MEBIBYTE = 1024 * 1024;
/**
 * What one request may hold, so a request cannot make the server read without end before its
 * signature is checked. The provider's own limit on a message is lower than these.
 */
const MULTIPART_LIMITS = {
  fileSize: fileSizeLimitBytes(),
  files: 50,
  fields: 200,
  fieldSize: 5 * BYTES_PER_MEBIBYTE,
} as const;
const ATTACHMENT_FIELD_PREFIX = 'attachment-';

/** A file part of the provider's multipart request, as the upload interceptor hands it over. */
interface UploadedPart {
  readonly fieldname: string;
  readonly originalname: string;
  readonly mimetype: string;
  readonly buffer: Buffer;
}

/**
 * The mail provider's webhook for email sent to a forwarding address (spec F71–F74). Only the
 * provider calls it, from its own servers, and every email must carry its signature. The
 * answer is the same whether an email was kept or discarded.
 */
@ApiTags('capture')
@Controller('email-intake')
export class EmailIntakeController {
  constructor(private readonly intake: EmailIntake) {}

  @Post()
  @ProviderWebhook()
  @UseGuards(EmailForwardingOnGuard, EmailIntakeRateGuard)
  @UseInterceptors(AnyFilesInterceptor({ limits: MULTIPART_LIMITS }))
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiConsumes('multipart/form-data', 'application/x-www-form-urlencoded')
  @ApiOperation({
    operationId: 'receiveInboundEmail',
    summary: 'The mail provider delivers an email sent to a forwarding address',
  })
  @ApiZodBody(InboundEmailSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Taken in, or discarded' })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Not signed by the mail provider, or signed too long ago',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off: this server has no EMAIL_INTAKE_DOMAIN',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too much email is arriving; the provider tries again later',
    schema: ApiErrorSchema,
  })
  async receiveInboundEmail(
    @ZodBody(InboundEmailSchema) email: InboundEmail,
    @UploadedFiles() parts: readonly UploadedPart[] | undefined,
  ): Promise<void> {
    await this.intake.receive(email, attachmentsIn(parts ?? []));
  }
}

function attachmentsIn(parts: readonly UploadedPart[]): EmailAttachment[] {
  return parts
    .filter(({ fieldname }) => fieldname.startsWith(ATTACHMENT_FIELD_PREFIX))
    .map((part) => ({
      name: part.originalname,
      mediaType: part.mimetype,
      content: part.buffer,
    }));
}
