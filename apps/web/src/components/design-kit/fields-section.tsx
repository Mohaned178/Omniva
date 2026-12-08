'use client';

import { useTranslations } from 'next-intl';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { KitDemo, KitSection } from './kit-parts';

export function FieldsSection() {
  const t = useTranslations('designKit.fields');
  return (
    <KitSection name="fields">
      <KitDemo title={t('textField')} className="grid max-w-md">
        <FormField label={t('nameLabel')} hint={t('nameHint')} defaultValue={t('nameValue')} />
        <FormField
          label={t('errorLabel')}
          defaultValue={t('errorValue')}
          error={t('errorMessage')}
        />
      </KitDemo>
      <KitDemo title={t('select')} className="grid max-w-md">
        <div className="space-y-1.5">
          <Label htmlFor="kit-select">{t('selectLabel')}</Label>
          <Select id="kit-select" defaultValue="monthly">
            <option value="monthly">{t('selectMonthly')}</option>
            <option value="yearly">{t('selectYearly')}</option>
          </Select>
        </div>
      </KitDemo>
      <KitDemo title={t('textarea')} className="grid max-w-md">
        <div className="space-y-1.5">
          <Label htmlFor="kit-textarea">{t('textareaLabel')}</Label>
          <Textarea id="kit-textarea" defaultValue={t('textareaValue')} />
        </div>
      </KitDemo>
      <KitDemo title={t('formAlert')} className="grid max-w-md">
        <FormAlert>{t('alertMessage')}</FormAlert>
      </KitDemo>
    </KitSection>
  );
}
