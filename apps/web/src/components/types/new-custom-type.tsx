'use client';

import { appModuleOf } from '@/lib/modules';
import { CustomTypeForm } from './custom-type-form';

/** The custom type form, with the area the link asked for, or General when it asked for none. */
export function NewCustomType({ area }: { readonly area: string | undefined }) {
  return (
    <CustomTypeForm area={(area === undefined ? undefined : appModuleOf(area)) ?? 'general'} />
  );
}
