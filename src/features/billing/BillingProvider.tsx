import { useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { UI_QA_ENABLED } from '~/qa/config';
import { useAppStore } from '~/stores/app/appStore';
import { openPurchaseSession, type BillingSession } from './services/purchaseSession';

import { BillingContext, useBillingConnection } from './BillingContext';

export function isBillingSupported() {
  return (
    !UI_QA_ENABLED &&
    process.env.EXPO_PUBLIC_ENV === 'develop' &&
    (Platform.OS === 'ios' || Platform.OS === 'android')
  );
}

export function useBilling() {
  return useBillingConnection().billing;
}

export function BillingProvider({ children }: PropsWithChildren) {
  const route = useContext(AuthRouteContext);
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const [active, setActive] = useState<{
    session: SessionSnapshot;
    billing: BillingSession | null;
    ownedProductCodes: readonly string[];
  }>();
  const [attempt, setAttempt] = useState(0);
  const closing = useRef(Promise.resolve());
  const enabled = isBillingSupported() && route === 'app';

  useEffect(() => {
    if (!enabled || !session?.userId || !isSessionCurrent(session)) return;
    const close = openPurchaseSession(
      session,
      (billing, ownedProductCodes) => setActive({ session, billing, ownedProductCodes }),
      closing.current,
    );
    return () => {
      closing.current = close();
    };
  }, [enabled, session, attempt]);

  const current =
    enabled && session && active?.session === session && isSessionCurrent(session)
      ? active
      : undefined;
  const reconnect = () => {
    if (current?.billing !== null) return;
    setActive(undefined);
    setAttempt((value) => value + 1);
  };
  return (
    <BillingContext.Provider
      value={{
        billing: current?.billing ?? null,
        ownedProductCodes: current?.ownedProductCodes ?? [],
        connecting: enabled && !current,
        reconnect,
      }}
    >
      {children}
    </BillingContext.Provider>
  );
}
