import { useLocale } from 'next-intl';

/** Every currency the platform knows, by code, named in the given language. */
function currenciesNamedIn(
  locale: string,
): readonly { readonly code: string; readonly name: string }[] {
  const names = new Intl.DisplayNames(locale, { type: 'currency' });
  return Intl.supportedValuesOf('currency').map((code) => ({
    code,
    name: names.of(code) ?? code,
  }));
}

/** The currencies a form offers, named in the user's language. */
export function useCurrenciesOffered(): readonly {
  readonly code: string;
  readonly name: string;
}[] {
  return currenciesNamedIn(useLocale());
}
