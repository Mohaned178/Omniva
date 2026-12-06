import { Injectable } from '@nestjs/common';
import {
  calendarDateIn,
  calendarDateOf,
  daysTodayCanBe,
  isLateReminder,
  type DueReminder,
} from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { OperationalAlerts } from '../platform/alerts/operational-alerts.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { WorkspaceNotificationTimes } from '../workspaces/workspace-notification-times.js';
import { dueOn } from './due-on.js';
import { ReminderEmails } from './reminder-emails.js';
import { workspacesWithDueNotices } from './workspaces-with-due-notices.js';

/** The alert an operator sees when a workspace has a Late reminder. */
const LATE_REMINDERS_ALERT = 'reminders.late';

/**
 * Finds Late reminders (GLOSSARY.md) and alerts Omniva's operators to every workspace that has
 * any (spec, Operations). A due notice stays until it is delivered, and an urgent one until its
 * email has gone out, so what is still due is what to look at.
 */
@Injectable()
export class LateReminders {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly emails: ReminderEmails,
    private readonly alerts: OperationalAlerts,
    private readonly clock: Clock,
  ) {}

  async check(): Promise<void> {
    const now = this.clock.now();
    for (const workspaceId of await workspacesWithDueNotices(this.database, daysTodayCanBe(now))) {
      const late = await this.countLateIn(workspaceId, now);
      if (late > 0)
        this.alerts.raise({ name: LATE_REMINDERS_ALERT, details: { workspaceId, late } });
    }
  }

  private async countLateIn(workspaceId: string, now: Date): Promise<number> {
    const times = await this.notificationTimes.of(workspaceId);
    const due = await this.dueIn(workspaceId, calendarDateIn(now, times.timeZone));
    // With no address to send to, no email is owed: the reminder is in the app.
    const hasRecipients = (await this.emails.recipientsOf(workspaceId)).length > 0;
    return due.filter((reminder) =>
      isLateReminder(withEmailOwedOnlyIf(reminder, hasRecipients), { now, times }),
    ).length;
  }

  /** The workspace's due notices today, each with its delivery to the app if it has one. */
  private async dueIn(workspaceId: string, today: CalendarDate): Promise<readonly DueReminder[]> {
    return this.database.$scopedTransaction({ workspaceId }, async (tx) => {
      const notices = await tx.reminderNotice.findMany({
        where: { workspaceId, ...dueOn(today) },
        select: {
          recordId: true,
          fieldKey: true,
          occursOn: true,
          daysBefore: true,
          remindOn: true,
          scheduledAt: true,
        },
      });
      const deliveries = await tx.reminderDelivery.findMany({
        where: { workspaceId, recordId: { in: notices.map(({ recordId }) => recordId) } },
        select: {
          recordId: true,
          fieldKey: true,
          occursOn: true,
          daysBefore: true,
          deliveredAt: true,
          isUrgent: true,
          emailedAt: true,
          emailRefusedAt: true,
        },
      });
      return notices.map((notice) => {
        const delivery = deliveries.find((candidate) => isOfNotice(candidate, notice));
        return {
          remindOn: calendarDateOf(notice.remindOn),
          scheduledAt: notice.scheduledAt ?? undefined,
          delivery: delivery && {
            deliveredAt: delivery.deliveredAt,
            owesEmail:
              delivery.isUrgent && delivery.emailedAt === null && delivery.emailRefusedAt === null,
          },
        };
      });
    });
  }
}

interface NoticeKey {
  readonly recordId: string;
  readonly fieldKey: string;
  readonly occursOn: Date;
  readonly daysBefore: number;
}

function isOfNotice(delivery: NoticeKey, notice: NoticeKey): boolean {
  return (
    delivery.recordId === notice.recordId &&
    delivery.fieldKey === notice.fieldKey &&
    delivery.occursOn.getTime() === notice.occursOn.getTime() &&
    delivery.daysBefore === notice.daysBefore
  );
}

function withEmailOwedOnlyIf(reminder: DueReminder, hasRecipients: boolean): DueReminder {
  if (reminder.delivery === undefined || hasRecipients) return reminder;
  return { ...reminder, delivery: { ...reminder.delivery, owesEmail: false } };
}
