/** What a suggestion rule knows of a Capture waiting in the Inbox. */
export interface CaptureFacts {
  readonly id: string;
  readonly text: string | null;
  /** The address that forwarded it, when it arrived as an email. */
  readonly emailSender: string | null;
  /** The subject it carried, when it arrived as an email. */
  readonly emailSubject: string | null;
}

/** A record already there, with every name the user may have given what it stands for. */
export interface KnownRecord {
  readonly id: string;
  /** Its title and name-like fields, such as a subscription's provider. */
  readonly names: readonly string[];
}

/** Everything a rule may look at, and nothing it could change. */
export interface CaptureSuggestionInput {
  readonly capture: CaptureFacts;
  /** The other Captures waiting in the same Inbox. */
  readonly otherCaptures: readonly CaptureFacts[];
  /** The records a Capture may match, such as the workspace's subscriptions. */
  readonly knownRecords: readonly KnownRecord[];
}

/**
 * What Omniva suggests about a Capture, for the user to confirm (spec F75, F76). It is never
 * acted on unasked. A new kind, such as a booking suggesting a trip, is a new member here
 * and a new rule; existing rules and their consumers keep working.
 */
export type CaptureSuggestion =
  | {
      readonly ruleId: string;
      readonly kind: 'matches_record';
      readonly recordId: string;
      readonly reason: string;
    }
  | {
      readonly ruleId: string;
      readonly kind: 'possible_duplicate';
      readonly captureId: string;
      readonly reason: string;
    }
  | {
      readonly ruleId: string;
      /** The Capture looks like a booking, so a Trip may be worth starting for it (spec H7 117). */
      readonly kind: 'create_trip';
      readonly reason: string;
    };

/**
 * One deterministic rule that looks at a Capture and says what it may be. Rules are
 * registered, not branched on (CODING_STANDARDS §3), and are pure: the same input always gives
 * the same suggestions.
 */
export interface CaptureSuggestionRule {
  /** Names the rule to the user, who is told why it asks. Unique across rules. */
  readonly id: string;
  suggest(input: CaptureSuggestionInput): readonly CaptureSuggestion[];
}
