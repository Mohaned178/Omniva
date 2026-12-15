import { Controller, Injectable, Logger, Module, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../src/identity/public.decorator.js';
import { RepeatingCheck } from '../../../src/platform/jobs/repeating-check.js';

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
    throw new Error(`Could not save ${FAILURE_PROBE_CONTENT} ${QUOTED_RECORD_CONTENT.join(' ')}`);
  }
}

/** What the probe's error quotes, for tests to look for where it must not go. */
export const FAILURE_PROBE_CONTENT = 'Grandmother Xylophone’s passport P1234567';

@Module({ controllers: [FailureProbeController] })
export class FailureProbeModule {}

/**
 * What a user might have put in a record, as a careless error message would quote it: the
 * title, a note, an amount, a date, a file's name and a Sensitive field's value. Tests create
 * records with these and look for them where they must not go.
 */
export const RECORD_CONTENT = {
  title: 'Zephyrine heirloom clock',
  note: 'Aunt Quillon’s hidden spare key',
  amount: '7654321.89',
  date: '2031-07-19',
  fileName: 'quillon-will-draft.pdf',
  sensitive: 'SENS-QX-90817',
} as const;
const QUOTED_RECORD_CONTENT = Object.values(RECORD_CONTENT);

/** A job in the worker that fails the way the endpoint does, with an error that quotes content. */
@Injectable()
class WorkerFailureProbe extends RepeatingCheck {
  protected readonly logger = new Logger(WorkerFailureProbe.name);
  protected readonly name = 'failure probe';
  protected readonly intervalMs = 60 * 60_000;

  protected perform(): Promise<void> {
    return Promise.reject(
      new Error(`Could not save ${FAILURE_PROBE_CONTENT} ${QUOTED_RECORD_CONTENT.join(' ')}`),
    );
  }
}

/** Mounted in the worker only, as the stand-in for a bug in a background job. */
@Module({ providers: [WorkerFailureProbe] })
export class WorkerFailureProbeModule {}
