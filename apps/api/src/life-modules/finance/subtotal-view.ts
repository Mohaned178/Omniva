import type { Subtotal } from '@omniva/domain-rules';

/** A subtotal as the API shows it, with its list of amounts copied so the answer owns it. */
export function subtotalViewOf({ converted, unconverted }: Subtotal) {
  return {
    converted: converted === null ? null : { ...converted },
    unconverted: unconverted.map((amount) => ({ ...amount })),
  };
}
