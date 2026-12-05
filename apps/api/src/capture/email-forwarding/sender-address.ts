const ADDRESS_IN_ANGLE_BRACKETS = /<([^<>]+)>/;

/**
 * The address in a sender as mail servers write one: either the bare address or a name with
 * the address in angle brackets. Lower case, since mailboxes ignore case; undefined when
 * there is no address in it.
 */
export function addressIn(sender: string): string | undefined {
  const candidate = (ADDRESS_IN_ANGLE_BRACKETS.exec(sender)?.[1] ?? sender).trim().toLowerCase();
  const parts = candidate.split('@');
  return parts.length === 2 && parts.every((part) => part.length > 0) ? candidate : undefined;
}
