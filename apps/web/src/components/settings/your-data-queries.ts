import type { CalendarFeedSettings, FullExport, UpdateCalendarFeedRequest } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { api } from '@/lib/api';

/** How often the page asks whether an export being prepared is ready. */
const EXPORT_POLL_MS = 3_000;

export const dataKeys = {
  exports: (workspaceId: string) => ['full-exports', workspaceId] as const,
  calendarFeed: (workspaceId: string) => ['calendar-feed', workspaceId] as const,
};

/**
 * The latest full exports, newest first. The page reads what the API says rather than
 * remembering a request, so reloading while one is being prepared still shows it, and it asks
 * again until the ZIP is ready.
 */
export function useFullExports() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: dataKeys.exports(workspaceId),
    queryFn: async (): Promise<readonly FullExport[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/exports', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The exports could not be loaded');
      return data.exports;
    },
    refetchInterval: (query) =>
      query.state.data?.some(({ status }) => status === 'preparing') === true
        ? EXPORT_POLL_MS
        : false,
  });
}

/** Refreshes the exports, after one is asked for or when a download shows the list is stale. */
export function useRefreshFullExports(): () => Promise<void> {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: dataKeys.exports(workspaceId) });
}

/** A fresh link that saves a ready export: they are short-lived, so none is kept. */
export function useExportDownloadLink() {
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshFullExports();
  return useMutation({
    mutationFn: async (exportId: string): Promise<string> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
        { params: { path: { workspaceId, exportId } } },
      );
      if (!data) throw new Error('The download link could not be made');
      return data.url;
    },
    // The list is out of date when the link is refused: the export ended or was never ready.
    onError: refresh,
  });
}

/** The calendar feed: whether it is on, its titles, its secret link and what leaves Omniva. */
export function useCalendarFeed() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: dataKeys.calendarFeed(workspaceId),
    queryFn: async (): Promise<CalendarFeedSettings> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/calendar-feed', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The calendar feed could not be loaded');
      return data;
    },
  });
}

/** Turns the feed on or off, or changes its titles; turning it on makes the secret link. */
export function useUpdateCalendarFeed() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateCalendarFeedRequest): Promise<CalendarFeedSettings> => {
      const { data } = await api.PUT('/v1/workspaces/{workspaceId}/calendar-feed', {
        params: { path: { workspaceId } },
        body,
      });
      if (!data) throw new Error('The calendar feed could not be changed');
      return data;
    },
    onSuccess: (feed) => {
      queryClient.setQueryData(dataKeys.calendarFeed(workspaceId), feed);
    },
  });
}

/** Makes a new secret link; the old one stops working at once. */
export function useReplaceCalendarFeedLink() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CalendarFeedSettings> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/calendar-feed/link', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The calendar feed link could not be replaced');
      return data;
    },
    onSuccess: (feed) => {
      queryClient.setQueryData(dataKeys.calendarFeed(workspaceId), feed);
    },
  });
}
