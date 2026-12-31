import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { paidCurrencyKey } from '~/features/wallet/queries/paidCurrencyQueries';
import { refreshMainAvatar } from '~/features/avatar/services/refreshMainAvatar';
import { queryClient, queryKeys } from '~/services/queryClient';
import { useUserStore } from '~/stores/user/userStore';
import { SessionSupersededError } from '~/utils/storage/errors';
import { billingApi, type BillingAccount } from '../api/billingApi';

export function updateAdFree(session: SessionSnapshot, isAdFree: boolean) {
  const { currentUser } = useUserStore.getState();
  if (!currentUser || !isSessionCurrent(session) || currentUser.id !== session.userId) return;
  if (typeof isAdFree === 'boolean' && currentUser.isAdFree !== isAdFree) {
    useUserStore.setState({ currentUser: { ...currentUser, isAdFree } });
  }
}

export async function refreshBilling(session: SessionSnapshot, previous?: BillingAccount) {
  const queryKey = ['billing', 'me', session] as const;
  const account = await queryClient.fetchQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const data = await billingApi.me(session, signal);
      if (!isSessionCurrent(session)) throw new SessionSupersededError();
      return data;
    },
    staleTime: 0,
    retry: false,
  });
  if (!isSessionCurrent(session)) throw new SessionSupersededError();
  updateAdFree(session, account.isAdFree);
  if (previous) void queryClient.invalidateQueries({ queryKey: paidCurrencyKey(session) });
  if (previous && previous.ownedProductCodes !== account.ownedProductCodes) {
    const owned = new Set(account.ownedProductCodes);
    const revoked = previous.ownedProductCodes.some((code) => !owned.has(code));
    if (revoked || previous.ownedProductCodes.length !== owned.size) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.avatar.all });
    }
    // 착장 조회 실패는 다음 앱 복귀 시 다시 확인한다.
    if (revoked) void refreshMainAvatar(session).catch(() => undefined);
  }
  return account;
}
