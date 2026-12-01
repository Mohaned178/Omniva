import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { FIELD_CLASS_NAME } from './field-styles';

/** A multi-line text input, for notes and details. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(FIELD_CLASS_NAME, className)} rows={3} {...props} />;
}
