import { useQuery } from '@tanstack/react-query';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { SessionSupersededError } from '~/utils/storage/errors';

export const paidCurrencyKey = (session: SessionSnapshot | null) =>
  ['paidCurrency', session] as const;

export function usePaidCurrencyBalance(session: SessionSnapshot | null, enabled = true) {
  return useQuery({
    queryKey: paidCurrencyKey(session),
    enabled: enabled && !!session?.userId,
    queryFn: async ({ signal }) => {
      if (!session || !isSessionCurrent(session)) throw new SessionSupersededError();
      const { data } = await apiClient.get<{ balance: number }>('/paid-currency', {
        sessionSnapshot: session,
        signal,
      });
      if (!isSessionCurrent(session)) throw new SessionSupersededError();
      return data.balance;
    },
    staleTime: 0,
    retry: false,
  });
}
