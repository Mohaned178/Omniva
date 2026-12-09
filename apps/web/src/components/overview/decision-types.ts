/** What the decision card says after the user answers, and how to take the answer back. */
export interface DecisionConfirmation {
  readonly message: string;
  /** Present only where an undo really exists (a kept renewal, a snooze, a started cancellation). */
  readonly undo?: () => Promise<unknown>;
}
