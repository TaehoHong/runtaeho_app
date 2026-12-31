import { useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { useAppStore } from '~/stores/app/appStore';
import { openPurchaseSession, type BillingSession } from './services/purchaseSession';

import { BillingContext, useBillingConnection, isBillingSupported } from './BillingContext';

export { isBillingSupported };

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
  const [store, setStore] = useState<{ session: SessionSnapshot; loadCatalog: () => void }>();
  const [attempt, setAttempt] = useState(0);
  const closing = useRef(Promise.resolve());
  const enabled = isBillingSupported() && route === 'app';

  useEffect(() => {
    if (!enabled || !session?.userId || !isSessionCurrent(session)) return;
    const { close, loadCatalog } = openPurchaseSession(
      session,
      (billing, ownedProductCodes) => setActive({ session, billing, ownedProductCodes }),
      closing.current,
    );
    setStore({ session, loadCatalog });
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
        loadCatalog: enabled && store && store.session === session ? store.loadCatalog : undefined,
        reconnect,
      }}
    >
      {children}
    </BillingContext.Provider>
  );
}
