/**
 * Marks an endpoint a service provider posts to from its own servers, such as the mail
 * provider's email events. Such a request carries no browser Origin and no session cookie, so
 * it cannot be forged by another site; the endpoint proves who sent it by the provider's
 * signature instead.
 */
export const IS_PROVIDER_WEBHOOK = Symbol('IS_PROVIDER_WEBHOOK');
