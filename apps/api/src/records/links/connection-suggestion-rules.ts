import { Injectable } from '@nestjs/common';
import type { ConnectionSuggestionRule } from './connection-suggestion-rule.js';

/**
 * Every connection suggestion rule. Life-module packs register theirs at start-up, as they do
 * their Types (ADR 0007), so Records core never changes for a new rule.
 */
@Injectable()
export class ConnectionSuggestionRules {
  private readonly rules = new Map<string, ConnectionSuggestionRule>();

  /** Adds a pack's rules; two rules with one id would make "why" ambiguous, so it stops start-up. */
  register(rules: readonly ConnectionSuggestionRule[]): void {
    for (const rule of rules) {
      if (this.rules.has(rule.id)) {
        throw new Error(`Two connection suggestion rules are called ${rule.id}`);
      }
      this.rules.set(rule.id, rule);
    }
  }

  /** Every rule, in the order it was registered. */
  all(): readonly ConnectionSuggestionRule[] {
    return [...this.rules.values()];
  }

  /** The rules that apply to a record of the Type being created. */
  appliedTo(typeKey: string): readonly ConnectionSuggestionRule[] {
    return [...this.rules.values()].filter(({ newTypeKeys }) => newTypeKeys.includes(typeKey));
  }
}
