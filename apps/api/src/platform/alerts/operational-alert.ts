/**
 * Something Omniva's operators must look at, such as a reminder schedule that had to be
 * repaired (spec, Operations). Details carry identifiers and counts only, never user content
 * (CODING_STANDARDS §7), so an alert can go anywhere an operator reads it.
 */
export interface OperationalAlert {
  readonly name: string;
  readonly details: Readonly<Record<string, string | number>>;
}
