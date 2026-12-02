import type { TypeDefinition } from '@omniva/schemas';
import {
  ANNUAL_RENEWAL_REMINDER_DAYS,
  IDENTITY_DOCUMENT_REMINDER_DAYS,
} from '../reminder-leads.js';

/** A Document that expires on `expiresOn`, reminding `daysBefore` days ahead. */
function expiringDocument(
  key: string,
  daysBefore: number,
  extraFields: TypeDefinition['fields'],
): TypeDefinition {
  return {
    key,
    block: 'document',
    homeModule: 'documents',
    fields: [...extraFields, { key: 'issuedOn', kind: 'date' }, { key: 'expiresOn', kind: 'date' }],
    keyDateFields: ['expiresOn'],
    expiryKeyDateField: 'expiresOn',
    defaultReminderRules: [{ keyDateField: 'expiresOn', daysBefore }],
    dateOrder: [{ earlier: 'issuedOn', later: 'expiresOn' }],
  };
}

/** An identity document: it identifies a person and expires, and takes months to renew. */
function identityDocument(key: string): TypeDefinition {
  return {
    ...expiringDocument(key, IDENTITY_DOCUMENT_REMINDER_DAYS, [
      { key: 'documentNumber', kind: 'text', isSensitive: true },
      { key: 'issuingCountry', kind: 'text' },
    ]),
    alsoShownIn: ['social'],
    hasHolder: true,
  };
}

const DOCUMENT = expiringDocument('document', ANNUAL_RENEWAL_REMINDER_DAYS, []);

const CONTRACT: TypeDefinition = {
  key: 'contract',
  block: 'document',
  homeModule: 'documents',
  fields: [
    { key: 'counterparty', kind: 'text' },
    { key: 'signedOn', kind: 'date' },
    { key: 'endsOn', kind: 'date' },
  ],
  keyDateFields: ['endsOn'],
  expiryKeyDateField: 'endsOn',
  defaultReminderRules: [{ keyDateField: 'endsOn', daysBefore: ANNUAL_RENEWAL_REMINDER_DAYS }],
  dateOrder: [{ earlier: 'signedOn', later: 'endsOn' }],
};

const RECEIPT_OR_INVOICE: TypeDefinition = {
  key: 'receipt_or_invoice',
  block: 'document',
  homeModule: 'documents',
  alsoShownIn: ['finance'],
  fields: [
    { key: 'issuer', kind: 'text' },
    { key: 'issuedOn', kind: 'date' },
    { key: 'amount', kind: 'number' },
    { key: 'currency', kind: 'text' },
  ],
  // What a receipt shows, kept as written; the Cost it is evidence of is what counts.
  moneyFields: [{ amountField: 'amount', currencyField: 'currency' }],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
};

const WARRANTY_DOCUMENT: TypeDefinition = {
  ...expiringDocument('warranty_document', ANNUAL_RENEWAL_REMINDER_DAYS, [
    { key: 'product', kind: 'text' },
  ]),
  alsoShownIn: ['assets'],
};

/** Documents & Files: the built-in Types whose home it is (ADR 0007). */
export const DOCUMENTS_PACK: readonly TypeDefinition[] = [
  DOCUMENT,
  identityDocument('passport'),
  identityDocument('id_card'),
  identityDocument('driving_licence'),
  identityDocument('residence_permit'),
  CONTRACT,
  RECEIPT_OR_INVOICE,
  WARRANTY_DOCUMENT,
];
