'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';

/**
 * What a data screen shows while its data loads, or when it can't be loaded. "Try again"
 * refetches every query that failed.
 */
export function QueryStatus({
  isError,
  shape,
  loadingLabel,
  errorMessage,
}: {
  readonly isError: boolean;
  readonly shape?: 'lines' | 'rows' | 'card';
  readonly loadingLabel?: string;
  readonly errorMessage?: string;
}) {
  const queryClient = useQueryClient();
  if (isError) {
    return (
      <ErrorState
        message={errorMessage}
        onRetry={() => {
          void queryClient.refetchQueries({ predicate: (query) => query.state.status === 'error' });
        }}
      />
    );
  }
  return <LoadingState shape={shape} label={loadingLabel} />;
}
