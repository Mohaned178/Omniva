import wording from './built-in-type-wording.en.json' with { type: 'json' };

/**
 * The English words of every built-in Type: its name, its "Add" and "New" wording, and the label
 * of each field. The one place they live: the web app shows them, and the API and the CSV
 * export read the same words (ADR 0011: a custom Type has the same shape, so its name sits in
 * its definition instead).
 */
export const builtInTypeWording = wording;

export type BuiltInTypeWording = typeof wording;

/** The key of every built-in Type that has wording. */
export type BuiltInTypeWordingKey = keyof BuiltInTypeWording;

type TypeWords = {
  readonly name: string;
  readonly fields: Readonly<Record<string, string>>;
};

function wordsOf(typeKey: string): TypeWords | undefined {
  return Object.hasOwn(wording, typeKey)
    ? (wording as Record<string, TypeWords>)[typeKey]
    : undefined;
}

/** What a built-in Type is called, such as "Vehicle"; undefined when the key is not built in. */
export function builtInTypeNameOf(typeKey: string): string | undefined {
  return wordsOf(typeKey)?.name;
}

/** What a built-in Type's field is called, such as "Registration number"; undefined when unknown. */
export function builtInFieldLabelOf(typeKey: string, fieldKey: string): string | undefined {
  const fields = wordsOf(typeKey)?.fields;
  return fields !== undefined && Object.hasOwn(fields, fieldKey) ? fields[fieldKey] : undefined;
}

/** The English name of every built-in Type. */
export function builtInTypeNames(): readonly string[] {
  return Object.values(wording).map(({ name }) => name);
}
