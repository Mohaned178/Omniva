'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { SecondFactorResetNotice } from '@/components/security/second-factor-reset-notice';
import { DeliveryProblemNotice } from '@/components/settings/delivery-problem-notice';
import { TimeZonePrompt } from '@/components/settings/time-zone-prompt';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { api } from '@/lib/api';
import { rememberSignInRequired } from '@/components/auth/sign-in-notice';
import { SIGN_IN_PATH, signInPathReturningTo } from '@/lib/routes';
import { AccountBlock } from './account-block';
import { LogoMark } from '@/components/art/logo-mark';
import { AppLogo } from './app-logo';
import { AppNav } from './app-nav';
import { PrintOrigin } from './print-origin';
import { PhoneSearchLink, SidebarAddButton, SidebarSearch } from './sidebar-tools';
import { SignOutProvider } from './sign-out-context';
import { CURRENT_SESSION_QUERY_KEY, useCurrentSession } from './use-current-session';

/**
 * The frame around every app page. It renders nothing of the app until the API confirms a
 * session, and sends anyone without one to sign in (spec, D3; ADR 0019). A page opened from a link
 * (an emailed one) asks to be returned to after sign-in, so the link is not lost.
 */
export function AppShell({
  children,
  isReturningAfterSignIn = false,
}: {
  readonly children: ReactNode;
  readonly isReturningAfterSignIn?: boolean;
}) {
  const t = useTranslations('appShell');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isError, isFetching, refetch } = useCurrentSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  // Only a settled answer counts: a cached "nobody" may be about to be replaced.
  const hasNoSession = session === null && !isFetching;

  useEffect(() => {
    if (!hasNoSession) return;
    // Opening a page that needs a session, not signing out: the sign-in card says so (A4).
    if (!isSigningOut) rememberSignInRequired();
    router.replace(
      isReturningAfterSignIn
        ? signInPathReturningTo(`${window.location.pathname}${window.location.search}`)
        : SIGN_IN_PATH,
    );
  }, [hasNoSession, isSigningOut, isReturningAfterSignIn, router]);

  async function signOut(): Promise<void> {
    setIsSigningOut(true);
    await api.POST('/v1/auth/sign-out');
    queryClient.removeQueries({ queryKey: CURRENT_SESSION_QUERY_KEY });
    router.replace(SIGN_IN_PATH);
  }

  if (isError) {
    return (
      <ShellStatus>
        <ErrorState
          message={t('unavailable')}
          onRetry={() => {
            void refetch();
          }}
        />
      </ShellStatus>
    );
  }
  if (!session) {
    return (
      <ShellStatus>
        <LoadingState label={t('loading')} />
      </ShellStatus>
    );
  }
  return (
    <div className="min-h-screen px-[max(env(safe-area-inset-left),env(safe-area-inset-right))] md:flex md:px-0">
      <a
        href="#content"
        className="bg-card border-outline sr-only rounded-md border-2 p-2 font-bold focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50"
      >
        {t('skipToContent')}
      </a>
      <PrintOrigin />
      {/* A phone: the top bar, with the logo and the search button. From md: the sidebar. */}
      <aside className="flex items-center gap-2.5 px-5 pt-[18px] pb-2.5 md:border-outline md:bg-paper-raised md:sticky md:top-0 md:h-screen md:w-62 md:shrink-0 md:flex-col md:items-stretch md:gap-1.5 md:overflow-y-auto md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden md:border-e-2 md:px-[18px] md:pt-6 md:pb-5 md:[@media(max-height:899px)]:pt-4 md:[@media(max-height:899px)]:pb-3 md:[@media(max-height:899px)]:gap-1 md:[@media(max-height:799px)]:pt-3 md:[@media(max-height:799px)]:pb-2">
        <AppLogo />
        <PhoneSearchLink />
        <SidebarAddButton />
        <SidebarSearch />
        <AppNav
          email={session.user.email}
          onSignOut={() => void signOut()}
          isSigningOut={isSigningOut}
        />
        <AccountBlock
          email={session.user.email}
          onSignOut={() => void signOut()}
          isSigningOut={isSigningOut}
          className="hidden pt-2.5 md:[@media(max-height:899px)]:pt-1 ps-2.5 md:flex"
        />
      </aside>
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-[1192px] min-w-0 flex-1 flex-col space-y-7 px-4 pt-2 pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none md:px-10 md:pt-10 md:pb-14 lg:px-12"
      >
        <div className="space-y-7 print:hidden">
          <SecondFactorResetNotice session={session} />
          <DeliveryProblemNotice />
          <TimeZonePrompt />
        </div>
        <SignOutProvider value={{ signOut: () => void signOut(), isSigningOut }}>
          <div className="flex-1">{children}</div>
        </SignOutProvider>
      </main>
    </div>
  );
}

/** The shell before a session is known: the logo and one calm state, centred. */
function ShellStatus({ children }: { readonly children: ReactNode }) {
  const app = useTranslations('app');
  return (
    <div className="mx-auto grid min-h-screen w-full max-w-md content-center gap-6 px-4">
      <div className="font-display flex items-center gap-2.5 text-2xl font-extrabold tracking-tight">
        <LogoMark />
        {app('name')}
      </div>
      {children}
    </div>
  );
}
