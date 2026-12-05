import { Injectable } from '@nestjs/common';
import {
  bookingConfirmationRule,
  duplicateCaptureRule,
  knownSenderRule,
  type CaptureSuggestionRule,
} from '@omniva/domain-rules';

/**
 * Every rule that suggests what a Capture is. A new kind of suggestion is a new rule registered here, and no existing rule changes
 * (CODING_STANDARDS §3).
 */
@Injectable()
export class CaptureSuggestionRules {
  private readonly rules = new Map<string, CaptureSuggestionRule>();

  constructor() {
    this.register([knownSenderRule, duplicateCaptureRule, bookingConfirmationRule]);
  }

  /** Adds rules; two with one id would make "why" ambiguous, so it stops start-up. */
  register(rules: readonly CaptureSuggestionRule[]): void {
    for (const rule of rules) {
      if (this.rules.has(rule.id)) {
        throw new Error(`Two capture suggestion rules are called ${rule.id}`);
      }
      this.rules.set(rule.id, rule);
    }
  }

  all(): readonly CaptureSuggestionRule[] {
    return [...this.rules.values()];
  }
}
