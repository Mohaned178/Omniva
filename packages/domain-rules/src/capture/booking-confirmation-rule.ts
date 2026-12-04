import type { CaptureSuggestionRule } from './capture-suggestion.js';

const BOOKING_WORDS =
  /\b(booking|booked|reservation|itinerary|e-?ticket|confirmation|confirmed)\b/iu;
const TRAVEL_WORDS =
  /\b(flights?|airlines?|airways|hotel|hostel|airbnb|check-?in|boarding pass|ferry|train ticket|railway|car hire)\b/iu;

/**
 * A forwarded booking confirmation suggests starting a trip (spec H7 117). It asks only when
 * the subject and text together carry both a word for a booking and a word for travel, so a
 * receipt that says "confirmation" or a newsletter about flights is left alone: a wrong
 * question costs the user more calm than a missed one.
 */
export const bookingConfirmationRule: CaptureSuggestionRule = {
  id: 'booking-confirmation-suggests-trip',
  suggest({ capture }) {
    const words = [capture.emailSubject, capture.text].filter((part) => part !== null).join('\n');
    if (!BOOKING_WORDS.test(words) || !TRAVEL_WORDS.test(words)) return [];
    return [
      {
        ruleId: 'booking-confirmation-suggests-trip',
        kind: 'create_trip',
        reason: 'This looks like a booking confirmation for travel.',
      },
    ];
  },
};
