import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';

export type StorePlatform = 'APP_STORE' | 'GOOGLE_PLAY';

export interface StoreProduct {
  platform: StorePlatform;
  storeSku: string;
  productCode: string;
  name: string;
  itemIds: number[];
  paidCurrencyAmount?: number | null;
}

export interface BillingAccount {
  accountUuid: string;
  products: StoreProduct[];
  ownedProductCodes: string[];
}

interface PurchaseProof {
  platform: StorePlatform;
  proof: string;
  storeSku: string;
  restore: boolean;
}

interface PurchaseResult {
  isConsumable?: boolean;
  productCode: string;
  status: 'PENDING' | 'GRANTED' | 'CANCELED' | 'REVOKED';
}

export const billingApi = {
  async me(sessionSnapshot: SessionSnapshot, signal: AbortSignal) {
    const response = await apiClient.get<BillingAccount>('/billing/me', {
      sessionSnapshot,
      signal,
    });
    return response.data;
  },

  async verify(sessionSnapshot: SessionSnapshot, body: PurchaseProof, signal: AbortSignal) {
    const response = await apiClient.post<PurchaseResult>('/billing/verify', body, {
      sessionSnapshot,
      signal,
    });
    return response.data;
  },
};
