import type { CaptureSuggestion, CaptureSuggestionRule } from './capture-suggestion.js';

/** Shorter company names ("HP", "BT") would match inside too many unrelated names. */
const MIN_COMPANY_NAME_LENGTH = 3;
const EMAIL_ADDRESS = /[\p{L}\p{N}._%+-]+@([\p{L}\p{N}.-]+\.\p{L}{2,})/gu;
/** In `vodafone.co.uk` the company is the label before these, not the one before `uk`. */
const SECOND_LEVEL_LABELS = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);

/** The company a domain belongs to: `billing.netflix.com` gives `netflix`. */
function companyOf(domain: string): string {
  const labels = domain.toLowerCase().split('.');
  const topLevel = labels.length - 1;
  const isCountryDomain = (labels[topLevel]?.length ?? 0) === 2;
  const hasSecondLevel = SECOND_LEVEL_LABELS.has(labels[topLevel - 1] ?? '');
  return labels[isCountryDomain && hasSecondLevel ? topLevel - 2 : topLevel - 1] ?? '';
}

function wordsOf(name: string): readonly string[] {
  return name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** A name is the company's when one of its words is the company or it starts with it. */
function isNamedAfter(name: string, company: string): boolean {
  const words = wordsOf(name);
  return words.includes(company) || words.join('').startsWith(company);
}

/**
 * An email from a sender whose company a record is named after matches that record, as a
 * Netflix receipt matches the Netflix subscription (spec F75). The sender is read from the
 * addresses in the email's text, such as a forwarded `From:` line, never from the address that
 * forwarded it, which is the user's own.
 */
export const knownSenderRule: CaptureSuggestionRule = {
  id: 'sender-matches-record',
  suggest({ capture, knownRecords }) {
    const forwarder = capture.emailSender?.toLowerCase();
    const domains = [...(capture.text ?? '').matchAll(EMAIL_ADDRESS)]
      .filter(([address]) => address.toLowerCase() !== forwarder)
      .flatMap(([, domain]) => domain ?? []);
    const suggestions: CaptureSuggestion[] = [];
    for (const record of knownRecords) {
      const domain = domains.find((candidate) => {
        const company = companyOf(candidate);
        return (
          company.length >= MIN_COMPANY_NAME_LENGTH &&
          record.names.some((name) => isNamedAfter(name, company))
        );
      });
      if (domain === undefined) continue;
      suggestions.push({
        ruleId: 'sender-matches-record',
        kind: 'matches_record',
        recordId: record.id,
        reason: `The email came from ${companyDomainOf(domain)}, which matches the name of this record.`,
      });
    }
    return suggestions;
  },
};

/** The domain as the company is known by it: `mail.netflix.com` is `netflix.com`. */
function companyDomainOf(domain: string): string {
  const labels = domain.toLowerCase().split('.');
  const company = companyOf(domain);
  return labels.slice(labels.lastIndexOf(company)).join('.');
}
