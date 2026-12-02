import type { SecurityOverview, Device, SecurityLogEntry } from '@omniva/schemas';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CURRENT_SESSION_QUERY_KEY } from '@/components/app/use-current-session';
import { api } from '@/lib/api';

const SECURITY_KEY = ['security-overview'] as const;
const DEVICES_KEY = ['security-devices'] as const;
const SECURITY_LOG_KEY = ['security-log'] as const;

/** Two-factor sign-in, Passkeys and any Second-factor reset under way. */
export function useSecurityOverview() {
  return useQuery({
    queryKey: SECURITY_KEY,
    queryFn: async (): Promise<SecurityOverview> => {
      const { data } = await api.GET('/v1/security');
      if (!data) throw new Error('Security could not be loaded');
      return data;
    },
  });
}

/** Every Device the user is signed in on. */
export function useDevices() {
  return useQuery({
    queryKey: DEVICES_KEY,
    queryFn: async (): Promise<Device[]> => {
      const { data } = await api.GET('/v1/security/devices');
      if (!data) throw new Error('Devices could not be loaded');
      return data;
    },
  });
}

/** The user's Security log, newest first. */
export function useSecurityLog() {
  return useQuery({
    queryKey: SECURITY_LOG_KEY,
    queryFn: async (): Promise<SecurityLogEntry[]> => {
      const { data } = await api.GET('/v1/security/log');
      if (!data) throw new Error('The Security log could not be loaded');
      return data;
    },
  });
}

/** After any change to the user's sign-in, everything about it is asked for again. */
export function useRefreshSecurity(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all(
      [SECURITY_KEY, DEVICES_KEY, SECURITY_LOG_KEY, CURRENT_SESSION_QUERY_KEY].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  };
}
