import type { EmailForwarding } from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const FORWARDING_KEY = ['email-forwarding'] as const;

const TOO_MANY_REQUESTS = 429;

/** The signed-in user's forwarding address and the senders it accepts. */
export function useEmailForwarding() {
  return useQuery({
    queryKey: FORWARDING_KEY,
    queryFn: async (): Promise<EmailForwarding> => {
      const { data } = await api.GET('/v1/email-forwarding');
      if (!data) throw new Error('The forwarding address could not be loaded');
      return data;
    },
  });
}

/** Replaces the forwarding address; the old one stops working at once. */
export function useChangeForwardingAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const { data } = await api.POST('/v1/email-forwarding/address');
      if (!data) throw new Error('The forwarding address could not be changed');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FORWARDING_KEY }),
  });
}

/** Why adding a sender did not work, in the two ways the page tells apart. */
export class AddSenderError extends Error {
  constructor(readonly isTooMany: boolean) {
    super('The sender could not be added');
  }
}

/** Adds a sender; Omniva emails its address a link to confirm it. */
export function useAddForwardingSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (address: string): Promise<void> => {
      const { data, response } = await api.POST('/v1/email-forwarding/senders', {
        body: { address },
      });
      if (!data) throw new AddSenderError(response.status === TOO_MANY_REQUESTS);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FORWARDING_KEY }),
  });
}

/** Stops accepting mail from a sender the user added. */
export function useRemoveForwardingSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (senderId: string): Promise<void> => {
      const { response } = await api.DELETE('/v1/email-forwarding/senders/{senderId}', {
        params: { path: { senderId } },
      });
      if (!response.ok) throw new Error('The sender could not be removed');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FORWARDING_KEY }),
  });
}

/** Confirms a sender with the token from the emailed link. */
export function useVerifyForwardingSender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (token: string): Promise<void> => {
      const { response } = await api.POST('/v1/email-forwarding/senders/verify', {
        body: { token },
      });
      if (!response.ok) throw new Error('The sender could not be verified');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FORWARDING_KEY }),
  });
}
