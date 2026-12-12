import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRIP_DOCUMENT_MARGIN_MONTHS,
  tripDocumentCheck,
  tripDocumentsRequiredThrough,
} from './trip-document-check.js';

const passport = (expiresOn: string | undefined) => ({
  id: 'passport-1',
  title: 'Passport',
  expiresOn,
});

function check(
  documents: readonly ReturnType<typeof passport>[],
  options: { endsOn?: string | undefined; marginMonths?: number | undefined } = {},
) {
  return tripDocumentCheck({
    tripEndsOn: 'endsOn' in options ? options.endsOn : '2027-03-17',
    marginMonths: options.marginMonths,
    documents,
  });
}

describe('an identity document for a trip', () => {
  it('uses six months after the trip by default', () => {
    expect(DEFAULT_TRIP_DOCUMENT_MARGIN_MONTHS).toBe(6);
    expect(check([passport('2027-09-17')]).requiredThrough).toEqual({
      year: 2027,
      month: 9,
      day: 17,
    });
  });

  it('is valid when it lasts exactly to the required day, and not a day less', () => {
    expect(check([passport('2027-09-17')]).outcome).toBe('valid');
    expect(check([passport('2027-09-16')]).outcome).toBe('expires_too_soon');
  });

  it('follows the margin the trip sets', () => {
    expect(check([passport('2027-04-17')], { marginMonths: 1 }).outcome).toBe('valid');
    expect(check([passport('2027-04-16')], { marginMonths: 1 }).outcome).toBe('expires_too_soon');
  });

  it('names the document the answer rests on', () => {
    expect(check([passport('2030-01-01')]).document).toEqual({
      id: 'passport-1',
      title: 'Passport',
    });
  });

  it('cannot tell from a month alone when the month straddles the required day', () => {
    expect(check([passport('2027-09')]).outcome).toBe('cannot_tell');
    expect(check([passport('2027-10')]).outcome).toBe('valid');
    expect(check([passport('2027-08')]).outcome).toBe('expires_too_soon');
  });

  it('cannot tell without an expiry or without the trip ending', () => {
    expect(check([passport(undefined)]).outcome).toBe('cannot_tell');
    expect(check([passport('missing')]).outcome).toBe('cannot_tell');
    expect(check([passport('2030-01-01')], { endsOn: undefined }).outcome).toBe('cannot_tell');
  });

  it('says there is none when the traveller has no document', () => {
    expect(check([]).outcome).toBe('no_document');
  });

  it('is valid when any one document lasts, and never told as valid when one cannot be read', () => {
    expect(
      check([passport('2026-01-01'), { id: 'id-1', title: 'ID card', expiresOn: '2030-01-01' }]),
    ).toMatchObject({ outcome: 'valid', document: { id: 'id-1' } });
    expect(check([passport('2026-01-01'), passport(undefined)]).outcome).toBe('cannot_tell');
  });

  it('falls back to the default for a margin that is not a whole number of months', () => {
    expect(check([passport('2027-09-17')], { marginMonths: -3 }).outcome).toBe('valid');
    expect(check([passport('2027-09-16')], { marginMonths: -3 }).outcome).toBe('expires_too_soon');
    expect(check([passport('2027-09-16')], { marginMonths: 2.5 }).outcome).toBe('expires_too_soon');
    expect(check([passport('2027-03-17')], { marginMonths: 0 }).outcome).toBe('valid');
  });
});

describe('the day documents must be valid through', () => {
  it('is the end of the trip plus the margin, whoever travels', () => {
    expect(tripDocumentsRequiredThrough('2027-03-18', undefined)).toEqual({
      year: 2027,
      month: 9,
      day: 18,
    });
    expect(tripDocumentsRequiredThrough('2027-03-18', 3)).toEqual({
      year: 2027,
      month: 6,
      day: 18,
    });
  });

  it('is not known while the trip has no end day', () => {
    expect(tripDocumentsRequiredThrough(undefined, 6)).toBeUndefined();
    expect(tripDocumentsRequiredThrough('2027-03', 6)).toBeUndefined();
  });
});
