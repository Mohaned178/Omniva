'use client';

import { normalizedTag } from '@omniva/domain-rules';
import { Plus, X } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState, type KeyboardEvent } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { FORM_INPUT_CLASS } from './form-styles';
import type { RecordFormValues } from './record-form-schema';

/** The separator that ends a tag as it is typed. */
const TAG_SEPARATOR = ',';

/**
 * The record's tags (spec C33): a text field that takes a word on Enter, a comma or leaving the
 * field, and the words so far as chips that can be removed. A word is kept in lower case and once,
 * however it was typed.
 */
export function TagsField() {
  const t = useTranslations('records.form.tags');
  const {
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useFormContext<RecordFormValues>();
  const tags = useWatch({ control, name: 'tags' });
  const [draft, setDraft] = useState('');

  function keep(text: string): void {
    const added = text
      .split(TAG_SEPARATOR)
      .map(normalizedTag)
      .filter((tag) => tag !== '');
    const current = getValues('tags');
    const next = [
      ...current,
      ...added.filter((tag, at) => !current.includes(tag) && added.indexOf(tag) === at),
    ];
    if (next.length !== current.length) setValue('tags', next, { shouldDirty: true });
    setDraft('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    // Enter adds the word; it does not save the form.
    if (event.key !== 'Enter') return;
    event.preventDefault();
    keep(draft);
  }

  return (
    <div className="grid gap-2.5">
      <FormField
        label={t('label')}
        hint={t('hint')}
        autoComplete="off"
        className={FORM_INPUT_CLASS}
        error={errors.tags ? t('invalid') : undefined}
        value={draft}
        onChange={(event) => {
          const { value } = event.target;
          if (value.includes(TAG_SEPARATOR)) keep(value);
          else setDraft(value);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          keep(draft);
        }}
      />
      {tags.length === 0 ? null : (
        <ul aria-label={t('listLabel')} className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="border-border bg-paper-raised text-label inline-flex items-center rounded-full border-2 ps-3"
            >
              {tag}
              <button
                type="button"
                aria-label={t('remove', { tag })}
                onClick={() => {
                  setValue(
                    'tags',
                    getValues('tags').filter((other) => other !== tag),
                    { shouldDirty: true },
                  );
                }}
                className="hover:bg-muted flex size-8 items-center justify-center rounded-full"
              >
                <X aria-hidden="true" focusable="false" size={14} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The name of one input of a custom field's row, which the form's types spell with a number. */
function inputName(
  index: number,
  property: 'label' | 'value',
): `customFields.${number}.${'label' | 'value'}` {
  return `customFields.${String(index)}.${property}` as `customFields.${number}.${'label' | 'value'}`;
}

/**
 * The record's own details beyond its Type's fields (spec C33): "Add a field" gives a label and
 * a value, each in a text field of its own row, and a row can be removed. A field is shown with
 * the record's details; it is never a Key date.
 */
export function CustomFieldsField() {
  const t = useTranslations('records.form.customFields');
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<RecordFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'customFields' });

  function messageOf(key: string | undefined): string | undefined {
    switch (key) {
      case undefined:
        return undefined;
      case 'needsLabel':
        return t('errors.needsLabel');
      case 'needsValue':
        return t('errors.needsValue');
      case 'duplicateLabel':
        return t('errors.duplicateLabel');
      default:
        return t('errors.tooLong');
    }
  }

  return (
    <div className="grid gap-3">
      {fields.map((row, index) => {
        const number = index + 1;
        const problem = errors.customFields?.[index];
        return (
          <div
            key={row.id}
            role="group"
            aria-label={t('group', { number })}
            className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <FormField
              label={t('label')}
              autoComplete="off"
              className={FORM_INPUT_CLASS}
              error={messageOf(problem?.label?.message)}
              {...register(inputName(index, 'label'))}
            />
            <FormField
              label={t('value')}
              autoComplete="off"
              className={FORM_INPUT_CLASS}
              error={messageOf(problem?.value?.message)}
              {...register(inputName(index, 'value'))}
            />
            <Button
              variant="outline"
              aria-label={t('remove', { number })}
              onClick={() => {
                remove(index);
              }}
              className="min-h-[49px] sm:mt-[26px]"
            >
              <X aria-hidden="true" focusable="false" size={16} strokeWidth={2} />
            </Button>
          </div>
        );
      })}
      {errors.customFields?.root === undefined &&
      errors.customFields?.message === undefined ? null : (
        <p role="alert" className="text-destructive text-sm">
          {t('errors.tooManyFields')}
        </p>
      )}
      <div>
        <Button
          variant="outline"
          onClick={() => {
            append({ label: '', value: '' });
          }}
        >
          <Plus aria-hidden="true" focusable="false" size={16} strokeWidth={2} />
          {t('add')}
        </Button>
      </div>
    </div>
  );
}
