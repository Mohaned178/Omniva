import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { CURRENT_SESSION_QUERY_KEY } from '@/components/app/use-current-session';
import { APP_HOME_PATH, returnPathFrom } from '@/lib/routes';
import { forgetSignInRequired } from './sign-in-notice';

/**
 * Takes someone who has just been signed in to the app: to the page given, else to the page they
 * were sent to sign in from, else to their Overview.
 */
export function useEnterApp(path?: string): () => void {
  const router = useRouter();
  const queryClient = useQueryClient();
  return () => {
    forgetSignInRequired();
    // A session looked up before signing in is stale; the app shell must ask again.
    queryClient.removeQueries({ queryKey: CURRENT_SESSION_QUERY_KEY });
    router.replace(path ?? returnPathFrom(window.location.search) ?? APP_HOME_PATH);
  };
}
