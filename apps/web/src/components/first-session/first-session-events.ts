import type { ClientProductEvent } from '@omniva/schemas';
import { api } from '@/lib/api';

/**
 * Tells Omniva a step of the first session happened, for the M8 measures (spec, Measurement):
 * which step, and the Starting point chosen, never anything the user wrote. Measuring never
 * holds the user up, so a failure is let go.
 */
export function reportFirstSessionEvent(event: ClientProductEvent): void {
  void api.POST('/v1/product-events', { body: event }).catch(() => undefined);
}
