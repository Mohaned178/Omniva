import { useTranslations } from 'next-intl';
import { useTypes } from './record-queries';

/**
 * The words for Types. Built-in Types are keyed by the Type's key in the translation files
 * (`types.<typeKey>`); a custom Type carries its own name and field labels, which the user
 * chose. Keys come from the API, so each lookup checks the key exists and falls back to the
 * key itself rather than failing.
 */
export function useTypeWording() {
  const t = useTranslations('types');
  const custom = useTranslations('customType');
  const types = useTypes();
  // Type and field keys are data from the API, so they can't be checked against the messages
  // at compile time; `t.has` checks them at run time instead.
  const wording = (key: string): string => (t.has(key as never) ? t(key as never) : key);
  const isBuiltIn = (typeKey: string) => t.has(`${typeKey}.name` as never);
  const customName = (typeKey: string): string | undefined =>
    isBuiltIn(typeKey) ? undefined : types.data?.find(({ key }) => key === typeKey)?.name;
  return {
    typeName: (typeKey: string) => customName(typeKey) ?? wording(`${typeKey}.name`),
    addType: (typeKey: string) => {
      const name = customName(typeKey);
      return name === undefined ? wording(`${typeKey}.add`) : custom('add', { name });
    },
    newType: (typeKey: string) => {
      const name = customName(typeKey);
      return name === undefined ? wording(`${typeKey}.new`) : custom('new', { name });
    },
    fieldLabel: (typeKey: string, fieldKey: string) =>
      t.has(`${typeKey}.fields.${fieldKey}` as never)
        ? wording(`${typeKey}.fields.${fieldKey}`)
        : (types.data
            ?.find(({ key }) => key === typeKey)
            ?.fields.find(({ key }) => key === fieldKey)?.label ?? fieldKey),
  };
}
