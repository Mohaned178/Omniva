import { describe, expect, it } from 'vitest';
import { suggestedReminderLead } from './suggested-reminder-lead.js';

describe('the reminder lead suggested for a Key date', () => {
  it('is the Type’s own lead when the date does not repeat or its cycle is long enough', () => {
    expect(suggestedReminderLead({ typeLead: 30 })).toBe(30);
    expect(
      suggestedReminderLead({ typeLead: 30, cycle: { frequency: 'yearly', interval: 1 } }),
    ).toBe(30);
    expect(
      suggestedReminderLead({ typeLead: 14, cycle: { frequency: 'monthly', interval: 1 } }),
    ).toBe(14);
  });

  it('shortens to a few days when the cycle comes round too often for the Type’s lead', () => {
    expect(
      suggestedReminderLead({ typeLead: 30, cycle: { frequency: 'monthly', interval: 1 } }),
    ).toBe(3);
    expect(
      suggestedReminderLead({ typeLead: 30, cycle: { frequency: 'weekly', interval: 1 } }),
    ).toBe(3);
  });

  it('is the day itself when even a few days would come before the previous occurrence', () => {
    expect(
      suggestedReminderLead({ typeLead: 30, cycle: { frequency: 'daily', interval: 2 } }),
    ).toBe(1);
    expect(
      suggestedReminderLead({ typeLead: 30, cycle: { frequency: 'daily', interval: 1 } }),
    ).toBe(0);
  });

  it('never suggests a lead longer than the Type’s own', () => {
    expect(suggestedReminderLead({ typeLead: 1, cycle: { frequency: 'daily', interval: 1 } })).toBe(
      0,
    );
    expect(
      suggestedReminderLead({ typeLead: 0, cycle: { frequency: 'weekly', interval: 1 } }),
    ).toBe(0);
  });
});
