import { Injectable } from '@nestjs/common';
import { calendarDateIn, collectKeyDates, warrantyStatusOf } from '@omniva/domain-rules';
import type { WarrantyStatus } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { WorkspaceNotificationTimes } from '../../workspaces/workspace-notification-times.js';
import { RecordLibrary } from '../../records/record-library.js';

/** The field of an Item's Type that holds the day its warranty ends. */
const WARRANTY_END_FIELD = 'warrantyExpiresOn';

/** A member seeing whether an Item is under warranty today (spec H2 94). */
@Injectable()
export class WarrantyLibrary {
  constructor(
    private readonly records: RecordLibrary,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  async statusOf(access: WorkspaceAccess, recordId: string): Promise<WarrantyStatus> {
    const record = await this.records.get(access, recordId);
    const { timeZone } = await this.notificationTimes.of(access.workspaceId);
    const endsOnText = record.fields[WARRANTY_END_FIELD];
    const keyDate = collectKeyDates([WARRANTY_END_FIELD], record.fields)[0];
    const status = warrantyStatusOf({
      today: calendarDateIn(this.clock.now(), timeZone),
      warrantyEndsOn:
        keyDate === undefined || keyDate.precision === 'missing'
          ? undefined
          : { precision: keyDate.precision, day: keyDate.day },
      lifecycleState: record.lifecycleState,
    });
    if (status.status === 'under_warranty' || status.status === 'past_warranty') {
      // The status is only ever dated when the field holds a date, which is text.
      return { status: status.status, endsOn: String(endsOnText) };
    }
    return status;
  }
}
