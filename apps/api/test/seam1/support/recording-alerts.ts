import type { OperationalAlert } from '../../../src/platform/alerts/operational-alert.js';
import { OperationalAlerts } from '../../../src/platform/alerts/operational-alerts.js';

/** Keeps every alert the worker raises, so a test can see what an operator would be told. */
export class RecordingAlerts extends OperationalAlerts {
  private readonly raised: OperationalAlert[] = [];

  raise(alert: OperationalAlert): void {
    this.raised.push(alert);
  }

  /** The alerts raised of one kind, in the order they came. */
  named(name: string): readonly OperationalAlert[] {
    return this.raised.filter((alert) => alert.name === name);
  }

  /** The alerts raised about one workspace, in the order they came. */
  about(workspaceId: string): readonly OperationalAlert[] {
    return this.raised.filter(({ details }) => details.workspaceId === workspaceId);
  }
}
