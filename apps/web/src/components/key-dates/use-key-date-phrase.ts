import { useTypeWording } from '@/components/records/use-type-wording';

/**
 * A Key date's field as a short phrase that a date can follow: "Renews on" reads "renews",
 * "Registration expires" reads "registration expires", "Due on" reads "due". Field labels are
 * written in that form (types.<type>.fields.<field>), so "Netflix renews 9 Dec" needs no table.
 */
export function useKeyDatePhrase() {
  const wording = useTypeWording();
  return (typeKey: string, fieldKey: string): string => {
    const label = wording.fieldLabel(typeKey, fieldKey).replace(/ on$/i, '');
    return label.charAt(0).toLowerCase() + label.slice(1);
  };
}
