import { useLocale } from 'next-intl';

export interface OfferedCurrency {
  readonly code: string;
  readonly name: string;
}

/** Every currency the platform knows, by code, named in the given language. */
export function currenciesOffered(locale: string): readonly OfferedCurrency[] {
  const names = new Intl.DisplayNames(locale, { type: 'currency' });
  return Intl.supportedValuesOf('currency').map((code) => ({
    code,
    name: names.of(code) ?? code,
  }));
}

/** The currencies a form offers, named in the user's language. */
export function useCurrenciesOffered(): readonly OfferedCurrency[] {
  return currenciesOffered(useLocale());
}
