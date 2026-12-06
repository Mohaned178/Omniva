import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { FIELD_CLASS_NAME } from './field-styles';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(FIELD_CLASS_NAME, className)} {...props} />;
}
