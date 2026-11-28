/** One of a user's email addresses, as Omniva emails them and tracks what becomes of it. */
export interface UserAddress {
  readonly userId: string;
  readonly address: string;
}
