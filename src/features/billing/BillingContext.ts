import { createContext, useContext } from 'react';
import type { BillingSession } from './services/purchaseSession';
import { hasAdRemoval } from './models/supporterProducts';

interface BillingConnection {
  ownedProductCodes: readonly string[];
  billing: BillingSession | null;
  connecting: boolean;
  reconnect: () => void;
}

export const BillingContext = createContext<BillingConnection>({
  billing: null,
  ownedProductCodes: [],
  connecting: false,
  reconnect: () => {},
});

export function useBillingConnection() {
  return useContext(BillingContext);
}

export function useHideBannerAds() {
  const { connecting, ownedProductCodes } = useBillingConnection();
  return connecting || hasAdRemoval(ownedProductCodes);
}
