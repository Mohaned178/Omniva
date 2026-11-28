/**
 * The mail server refused the message for good, as for an address that does not exist (an
 * SMTP 5xx reply). Trying again cannot help, unlike any other failure to send. Every
 * EmailSender throws this for a permanent refusal (CODING_STANDARDS §3, Liskov).
 */
export class EmailRefused extends Error {
  override readonly name = 'EmailRefused';
}
