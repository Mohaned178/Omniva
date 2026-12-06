import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { FIELD_CLASS_NAME } from './field-styles';

/** A native select, which is labelled and keyboard-operable on every device. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(FIELD_CLASS_NAME, className)} {...props} />;
}
