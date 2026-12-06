import { Controller, Module, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../src/identity/public.decorator.js';

/** Where the probe endpoint lives, under the API's /v1 prefix. */
export const FAILURE_PROBE_PATH = '/v1/failure-probe';

/**
 * A stand-in for a bug Omniva has not found yet: an endpoint that fails with an error whose
 * message quotes what the user sent, as a careless error message would. Mounted only in the
 * test harness and left out of the API's OpenAPI document.
 */
@ApiExcludeController()
@Public()
@Controller('failure-probe')
class FailureProbeController {
  @Post()
  fail(): never {
    throw new Error(`Could not save ${FAILURE_PROBE_CONTENT}`);
  }
}

/** What the probe's error quotes, for tests to look for where it must not go. */
export const FAILURE_PROBE_CONTENT = 'Grandmother Xylophone’s passport P1234567';

@Module({ controllers: [FailureProbeController] })
export class FailureProbeModule {}
