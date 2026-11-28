import { Injectable, Logger } from '@nestjs/common';
import type { OperationalAlert } from './operational-alert.js';
import { OperationalAlerts } from './operational-alerts.js';

/** Writes each alert to the error log, which carries identifiers and counts only. */
@Injectable()
export class LoggedOperationalAlerts extends OperationalAlerts {
  private readonly logger = new Logger('OperationalAlert');

  raise({ name, details }: OperationalAlert): void {
    this.logger.error(`${name} ${JSON.stringify(details)}`);
  }
}
