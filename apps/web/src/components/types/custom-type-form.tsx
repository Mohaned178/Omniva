'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { foldedText } from '@omniva/domain-rules';
import {
  CUSTOM_TYPE_BLOCKS,
  FIELD_KINDS,
  KEY_DATE_KINDS,
  MAX_CUSTOM_TYPE_FIELDS,
  type LifeModule,
} from '@omniva/schemas';
import { List, Plus, X } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import {
  Controller,
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { FORM_INPUT_CLASS } from '@/components/records/form-styles';
import { RemindMeField } from '@/components/records/remind-me-field';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AREA_PAGES, GENERAL_MODULE } from '@/lib/modules';
import { APP_HOME_PATH, modulePath } from '@/lib/routes';
import {
  customTypeFormSchema,
  DEFAULT_REMINDER,
  NEW_DETAIL,
  type CustomTypeFormOutput,
  type CustomTypeFormValues,
} from './custom-type-form-schema';
import { TypeNameTakenError, useMakeCustomType } from './use-make-custom-type';

const TITLE_CLASS =
  'text-[30px] leading-[1.05] tracking-[-0.03em] md:text-[44px] md:leading-[1.05]';

/**
 * Making a custom type (Figma-less; the record form's card style): a name, where it lives, what
 * kind of thing it is, and its details, some of which are important dates with a reminder. On
 * saving, the user lands on the form for the first record of the new type.
 */
export function CustomTypeForm({ area }: { readonly area: LifeModule | undefined }) {
  const t = useTranslations('customType');
  const areas = useTranslations('modulesShort');
  const make = useMakeCustomType();
  const methods = useForm<CustomTypeFormValues, unknown, CustomTypeFormOutput>({
    resolver: zodResolver(customTypeFormSchema),
    defaultValues: { name: '', homeModule: area ?? '', block: 'item', fields: [] },
  });
  const { handleSubmit } = methods;

  return (
    <FormProvider {...methods}>
      <div className="grid gap-7">
        <PageHeader
          title={t('title')}
          description={t('intro')}
          breadcrumbs={
            area === undefined
              ? [{ label: t('crumb') }]
              : [{ label: areas(area), href: modulePath(area) }, { label: t('crumb') }]
          }
          titleClassName={TITLE_CLASS}
        />
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit((values) => {
              make.mutate(values, {
                onError: (error) => {
                  if (error instanceof TypeNameTakenError) methods.setFocus('name');
                },
              });
            })(event);
          }}
          className="grid max-w-3xl gap-6"
        >
          {make.isError && !(make.error instanceof TypeNameTakenError) ? (
            <FormAlert>{t('errors.saveFailed')}</FormAlert>
          ) : null}
          <BasicsCard
            takenName={
              make.error instanceof TypeNameTakenError ? make.error.refusedName : undefined
            }
          />
          <DetailsCard />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={make.isPending}>
              {make.isPending ? t('saving') : t('save')}
            </Button>
            <ButtonLink
              href={area === undefined ? APP_HOME_PATH : modulePath(area)}
              variant="outline"
            >
              {t('cancel')}
            </ButtonLink>
          </div>
        </form>
      </div>
    </FormProvider>
  );
}

/** The name field and the rest of what a type is; `takenName` is a name the API just refused. */
function BasicsCard({ takenName }: { readonly takenName: string | undefined }) {
  const t = useTranslations('customType');
  const modules = useTranslations('modules');
  const areaId = useId();
  const blockId = useId();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<CustomTypeFormValues>();
  const nameError = errors.name;
  const typedName = useWatch({ control, name: 'name' });
  // A name that was refused stays flagged only while it is the one in the field.
  const isNameTaken = takenName !== undefined && foldedText(typedName) === foldedText(takenName);

  return (
    <SectionCard title={t('basics')} icon={List} className="gap-4">
      <FormField
        label={t('name')}
        hint={t('nameHint')}
        isRequired
        autoComplete="off"
        className={FORM_INPUT_CLASS}
        error={
          nameError !== undefined
            ? nameError.type === 'too_big'
              ? t('errors.nameTooLong')
              : t('errors.nameRequired')
            : isNameTaken
              ? t('errors.nameTaken', { name: takenName })
              : undefined
        }
        {...register('name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={areaId}>{t('area')}</Label>
          <Select
            id={areaId}
            className={FORM_INPUT_CLASS}
            aria-invalid={errors.homeModule === undefined ? undefined : true}
            aria-describedby={errors.homeModule === undefined ? undefined : `${areaId}-error`}
            {...register('homeModule')}
          >
            <option value="">{t('chooseArea')}</option>
            {AREA_PAGES.map((module) => (
              <option key={module} value={module}>
                {module === GENERAL_MODULE ? t('general') : modules(module)}
              </option>
            ))}
          </Select>
          {errors.homeModule === undefined ? null : (
            <p id={`${areaId}-error`} className="text-secondary text-destructive">
              {t('errors.areaRequired')}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={blockId}>{t('block')}</Label>
          <Select id={blockId} className={FORM_INPUT_CLASS} {...register('block')}>
            {CUSTOM_TYPE_BLOCKS.map((block) => (
              <option key={block} value={block}>
                {t(`blocks.${block}` as never)}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </SectionCard>
  );
}

function DetailsCard() {
  const t = useTranslations('customType');
  const { control } = useFormContext<CustomTypeFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'fields' });
  const isFull = fields.length >= MAX_CUSTOM_TYPE_FIELDS;

  return (
    <SectionCard title={t('details')} description={t('detailsIntro')} icon={List} className="gap-4">
      {fields.map((row, index) => (
        <DetailRow
          key={row.id}
          index={index}
          onRemove={() => {
            remove(index);
          }}
        />
      ))}
      <div className="grid justify-items-start gap-2">
        <Button
          variant="outline"
          disabled={isFull}
          onClick={() => {
            append(NEW_DETAIL);
          }}
        >
          <Plus aria-hidden="true" focusable="false" size={16} strokeWidth={2} />
          {t('addDetail')}
        </Button>
        {isFull ? (
          <p className="text-muted-foreground text-secondary">
            {t('tooManyDetails', { count: MAX_CUSTOM_TYPE_FIELDS })}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}

type DetailProperty = 'label' | 'kind' | 'isKeyDate' | 'reminder';

/** The name of one input of a detail's row, which the form's types spell with a number. */
function inputName<Property extends DetailProperty>(
  index: number,
  property: Property,
): `fields.${number}.${Property}` {
  return `fields.${String(index)}.${property}` as `fields.${number}.${Property}`;
}

function DetailRow({ index, onRemove }: { readonly index: number; readonly onRemove: () => void }) {
  const t = useTranslations('customType');
  const number = index + 1;
  const switchId = useId();
  const kindId = useId();
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<CustomTypeFormValues>();
  const kind = useWatch({ control, name: inputName(index, 'kind') });
  const isDate = KEY_DATE_KINDS.includes(kind);
  const isImportant = useWatch({ control, name: inputName(index, 'isKeyDate') });
  const problem = errors.fields?.[index]?.label;

  return (
    <div
      role="group"
      aria-label={t('group', { number })}
      className="border-border grid gap-3 rounded-[14px] border-2 p-4"
    >
      <div className="grid items-start gap-3 sm:grid-cols-[1fr_180px_auto]">
        <FormField
          label={t('detailName')}
          autoComplete="off"
          className={FORM_INPUT_CLASS}
          error={
            problem === undefined
              ? undefined
              : problem.type === 'too_big'
                ? t('errors.detailNameTooLong')
                : problem.type === 'custom'
                  ? t('errors.detailNameTwice')
                  : t('errors.detailNameRequired')
          }
          {...register(inputName(index, 'label'))}
        />
        <div className="space-y-1.5">
          <Label htmlFor={kindId}>{t('detailKind')}</Label>
          <Select id={kindId} className={FORM_INPUT_CLASS} {...register(inputName(index, 'kind'))}>
            {FIELD_KINDS.map((option) => (
              <option key={option} value={option}>
                {t(`kinds.${option}`)}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="outline"
          aria-label={t('remove', { number })}
          onClick={onRemove}
          className="min-h-[49px] sm:mt-[26px]"
        >
          <X aria-hidden="true" focusable="false" size={16} strokeWidth={2} />
        </Button>
      </div>
      {isDate ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-3">
            <Controller
              control={control}
              name={inputName(index, 'isKeyDate')}
              render={({ field }) => (
                <Switch
                  id={switchId}
                  aria-labelledby={`${switchId}-label`}
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked);
                    setValue(inputName(index, 'reminder'), checked ? DEFAULT_REMINDER : '');
                  }}
                />
              )}
            />
            <span id={`${switchId}-label`} className="text-secondary font-bold">
              {t('important')}
            </span>
          </div>
          {isImportant ? (
            <Controller
              control={control}
              name={inputName(index, 'reminder')}
              render={({ field }) => (
                <RemindMeField
                  describedBy={`${switchId}-label`}
                  daysBefore={field.value}
                  onChange={field.onChange}
                  suggested={undefined}
                  typesWording=""
                  isCancellable={false}
                />
              )}
            />
          ) : (
            <p className="text-muted-foreground text-secondary">{t('importantHint')}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
