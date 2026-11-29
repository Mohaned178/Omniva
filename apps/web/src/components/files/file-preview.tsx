'use client';

import type { StoredFile } from '@omniva/schemas';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { QueryStatus } from '@/components/records/query-status';
import { api } from '@/lib/api';

const PDF_PREVIEW_TYPE = 'application/pdf';

/** An image or PDF shown in the page, fetched through a fresh short-lived link. */
export function FilePreview({ file }: { readonly file: StoredFile }) {
  const t = useTranslations('files');
  const workspaceId = useWorkspaceId();
  const link = useQuery({
    queryKey: ['files', workspaceId, 'preview', file.id],
    queryFn: async (): Promise<string> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/preview-link', {
        params: { path: { workspaceId, fileId: file.id } },
      });
      if (!data) throw new Error('The preview link could not be made');
      return data.url;
    },
    // A link expires in minutes; a preview opened again later asks for a new one.
    gcTime: 0,
    staleTime: 0,
  });

  if (link.data === undefined) return <QueryStatus isError={link.isError} />;
  if (file.previewType === PDF_PREVIEW_TYPE) {
    return (
      <iframe
        src={link.data}
        title={t('previewTitle', { name: file.name })}
        className="h-[32rem] w-full rounded-md border"
      />
    );
  }
  return (
    // A short-lived signed link, not an asset Next.js could optimize.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={link.data}
      alt={t('previewTitle', { name: file.name })}
      className="max-h-[32rem] rounded-md border"
    />
  );
}
