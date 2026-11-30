'use client';

import { DOCUMENT_VIEWS, type DocumentView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { QueryStatus } from '@/components/records/query-status';
import { RecordRows } from '@/components/records/record-rows';
import { Button } from '@/components/ui/button';
import { useDocuments } from './document-queries';

/**
 * The documents in use, found by what they are: all of them, or through a smart view. There is
 * no folder tree (spec H1, story 89).
 */
export function DocumentList() {
  const t = useTranslations('documents');
  const [view, setView] = useState<DocumentView | undefined>(undefined);
  const documents = useDocuments(view);

  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('views.label')} className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          aria-pressed={view === undefined}
          onClick={() => {
            setView(undefined);
          }}
        >
          {t('views.all')}
        </Button>
        {DOCUMENT_VIEWS.map((option) => (
          <Button
            key={option}
            variant="outline"
            aria-pressed={view === option}
            onClick={() => {
              setView(option);
            }}
          >
            {t(`views.${option}`)}
          </Button>
        ))}
      </div>
      {documents.data === undefined ? (
        <QueryStatus isError={documents.isError} />
      ) : (
        <RecordRows records={documents.data} />
      )}
    </div>
  );
}
