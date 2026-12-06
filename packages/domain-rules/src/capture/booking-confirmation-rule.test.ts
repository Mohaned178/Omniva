import { describe, expect, it } from 'vitest';
import { bookingConfirmationRule } from './booking-confirmation-rule.js';

function suggestFor(subject: string | null, text: string | null) {
  return bookingConfirmationRule.suggest({
    capture: { id: 'c1', text, emailSender: 'me@mail.example.test', emailSubject: subject },
    otherCaptures: [],
    knownRecords: [],
  });
}

describe('a booking confirmation', () => {
  it('suggests creating a trip, saying why', () => {
    const suggestions = suggestFor('Your flight booking confirmation', 'Departure 10 March 07:45');
    expect(suggestions).toEqual([
      {
        ruleId: 'booking-confirmation-suggests-trip',
        kind: 'create_trip',
        reason: 'This looks like a booking confirmation for travel.',
      },
    ]);
  });

  it('is recognised from the text when the subject says little', () => {
    expect(
      suggestFor('Fwd: details', 'Hotel reservation confirmed. Check-in 10 March.'),
    ).toHaveLength(1);
  });

  it('suggests nothing for a receipt that only mentions a booking-like word', () => {
    expect(
      suggestFor('Your Netflix receipt', 'Thanks for your payment. Confirmation 12345'),
    ).toEqual([]);
  });

  it('suggests nothing for a flight word without a booking, or a booking without travel', () => {
    expect(suggestFor('Flight deals this week', 'Cheap flights to everywhere')).toEqual([]);
    expect(suggestFor('Booking confirmation', 'Your table at the restaurant is booked')).toEqual(
      [],
    );
  });

  it('suggests nothing for a note with no text', () => {
    expect(suggestFor(null, null)).toEqual([]);
  });
});
