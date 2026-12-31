import { Platform } from 'react-native';
import { UI_QA_ENABLED } from '~/qa/config';
import { createContext, useContext, useEffect } from 'react';
import type { BillingSession } from './services/purchaseSession';

export function isBillingSupported() {
  return (
    !UI_QA_ENABLED &&
    process.env.EXPO_PUBLIC_ENV === 'develop' &&
    (Platform.OS === 'ios' || Platform.OS === 'android')
  );
}

interface BillingConnection {
  ownedProductCodes: readonly string[];
  billing: BillingSession | null;
  connecting: boolean;
  loadCatalog?: (() => void) | undefined;
  reconnect: () => void;
}

export const BillingContext = createContext<BillingConnection>({
  billing: null,
  ownedProductCodes: [],
  connecting: false,
  reconnect: () => {},
});

export function useBillingConnection(enabled = true) {
  const connection = useContext(BillingContext);
  const { loadCatalog } = connection;
  useEffect(() => {
    if (enabled) loadCatalog?.();
  }, [enabled, loadCatalog]);
  return connection;
}
