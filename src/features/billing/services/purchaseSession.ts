import type { Purchase } from 'expo-iap';
import { AppState, Platform } from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import {
  billingApi,
  type BillingAccount,
  type StorePlatform,
  type StoreProduct,
} from '../api/billingApi';
import { isSupporterProduct } from '../models/supporterProducts';
import { refreshBilling, updateAdFree } from '../queries/billingQueries';

type PurchaseSource = 'update' | 'unfinished' | 'owned';

export type PurchaseState =
  'requesting' | 'pending' | 'verifying' | 'retry' | 'cancelled' | 'failed';

export type StoreOffer = Omit<StoreProduct, 'platform'> & {
  displayPrice: string;
  currency: string;
};

export interface BillingSession {
  readonly products: readonly StoreProduct[];
  readonly ownedProductCodes: readonly string[];
  readonly purchaseStates: ReadonlyMap<string, PurchaseState>;
  readonly isSyncing: boolean;
  offers(): Promise<StoreOffer[]>;
  purchase(sku: string, offer?: StoreOffer): Promise<void>;
  restore(): Promise<void>;
}

function belongsToAccount(purchase: Purchase, account: BillingAccount) {
  if (Platform.OS === 'ios' && purchase.store === 'apple' && 'appAccountToken' in purchase) {
    return (
      purchase.environmentIOS?.toLowerCase() === 'sandbox' &&
      purchase.appAccountToken?.toLowerCase() === account.accountUuid
    );
  }
  return (
    Platform.OS === 'android' &&
    purchase.store === 'google' &&
    'obfuscatedAccountIdAndroid' in purchase &&
    purchase.obfuscatedAccountIdAndroid === account.accountUuid
  );
}

export function openPurchaseSession(
  session: SessionSnapshot,
  onChange: (value: BillingSession | null, ownedProductCodes: readonly string[]) => void,
  previousClose: Promise<void>,
) {
  const cancel = new AbortController();
  const current = () => !cancel.signal.aborted && isSessionCurrent(session);
  const platform: StorePlatform = Platform.OS === 'ios' ? 'APP_STORE' : 'GOOGLE_PLAY';
  const processing = new Set<string>();
  const states = new Map<string, PurchaseState>();
  const awaitingRefresh = new Set<string>();
  const subscriptions: { remove(): void }[] = [];
  let account: BillingAccount | undefined;
  let initialAccount: Promise<void> | undefined;
  let accountRefresh = Promise.resolve();
  let store: typeof import('expo-iap');
  let connected = false;
  let connecting: Promise<boolean> | undefined;
  let requesting: string | undefined;
  let loading = false;
  let products: StoreProduct[] = [];
  let listed = new Map<string, StoreProduct>();
  const restore = () => syncPurchases(true);
  let needsRecovery = true;
  let resumeId = 0;

  function publish() {
    if (!connected || !account || !current()) return;
    onChange(
      {
        offers,
        purchase,
        restore,
        products: visibleProducts(),
        ownedProductCodes: account.ownedProductCodes,
        purchaseStates: new Map(states),
        isSyncing: loading,
      },
      account.ownedProductCodes,
    );
  }

  function setState(sku: string, state?: PurchaseState) {
    if (states.get(sku) === state) return;
    awaitingRefresh.delete(sku);
    if (state) states.set(sku, state);
    else states.delete(sku);
    publish();
  }

  function refreshAccount() {
    // 검증 후 조회가 검증 전에 시작된 요청의 응답을 공유하지 않도록 순서를 보장한다.
    accountRefresh = accountRefresh.then(loadAccount, loadAccount);
    return accountRefresh;
  }

  function ensureAccount() {
    if (account) return;
    initialAccount ??= refreshAccount().finally(() => {
      initialAccount = undefined;
    });
    return initialAccount;
  }

  async function loadAccount() {
    if (!current()) return;
    const confirmed = [...awaitingRefresh];
    const previous = account;
    try {
      account = await refreshBilling(session, previous);
      if (previous?.products !== account.products) {
        products = account.products.filter((product) => product.platform === platform);
      }
      for (const sku of confirmed) {
        states.delete(sku);
        awaitingRefresh.delete(sku);
      }
    } catch (error) {
      // 거래 완료 후 계정 조회만 실패했다면 다음 조회로 복구한다.
      for (const sku of confirmed) states.set(sku, 'retry');
      throw error;
    } finally {
      if (confirmed.length || account !== previous) publish();
    }
  }

  async function verify(purchase: Purchase, proof: string, source: PurchaseSource) {
    // 응답이 유실되면 재결제 대신 같은 거래의 다음 검증을 기다린다.
    setState(purchase.productId, 'verifying');
    const result = await billingApi.verify(
      session,
      { platform, proof, storeSku: purchase.productId, restore: source !== 'update' },
      cancel.signal,
    );
    if (!current()) return;
    if (result.status === 'PENDING') return setState(purchase.productId, 'pending');
    if (platform === 'APP_STORE' && source !== 'owned' && result.status === 'GRANTED') {
      await store.finishTransaction({ purchase, isConsumable: result.isConsumable ?? false });
    }
    awaitingRefresh.add(purchase.productId);
  }

  async function reconcile(update?: Purchase, manual = false) {
    const attempted = new Set<string>();
    let failed = false;

    async function process(purchase: Purchase, source: PurchaseSource) {
      if (!current()) return;
      if (!account) await ensureAccount();
      if (!current() || !account || !belongsToAccount(purchase, account)) return;
      if (requesting === purchase.productId) requesting = undefined;
      if (purchase.purchaseState === 'pending') {
        setState(purchase.productId, 'pending');
        return;
      }
      if (purchase.purchaseState !== 'purchased') return;
      const proof = platform === 'APP_STORE' ? purchase.transactionId : purchase.purchaseToken;
      if (!proof) {
        setState(purchase.productId, 'retry');
        failed = true;
        return;
      }
      if (processing.has(proof)) return;
      processing.add(proof);
      attempted.add(proof);
      try {
        await verify(purchase, proof, source);
      } catch {
        setState(purchase.productId, 'retry');
        failed = true;
      }
    }

    try {
      if (update) {
        await process(update, 'update');
      } else {
        if (platform === 'APP_STORE') {
          for (const item of await store.getPendingTransactionsIOS())
            await process(item, 'unfinished');
        }
        if (!current()) return;
        if (manual || platform === 'GOOGLE_PLAY') {
          for (const item of await store.getAvailablePurchases()) {
            if (
              !manual &&
              'isAcknowledgedAndroid' in item &&
              item.isAcknowledgedAndroid &&
              requesting !== item.productId &&
              !unresolved(item.productId)
            )
              continue;
            await process(item, 'owned');
          }
        }
      }
    } finally {
      // 서버 지급 이후 거래 완료나 응답 수신만 실패한 경우에도 보유 상태를 갱신한다.
      try {
        if (current() && (attempted.size || manual || awaitingRefresh.size)) await refreshAccount();
      } finally {
        for (const proof of attempted) processing.delete(proof);
      }
    }
    if (failed) throw new Error('Purchase verification pending');
  }

  function retryOnResume() {
    if ((!connected || !account) && current()) onChange(null, account?.ownedProductCodes ?? []);
    if (__DEV__ && current()) console.warn('[Billing] Verification deferred until next resume');
  }

  function handlePurchaseError(sku: string | undefined, code: unknown) {
    if (!sku || !current()) return;
    if (code === store.ErrorCode.DeferredPayment || code === store.ErrorCode.Pending) {
      setState(sku, 'pending');
    } else if (code === store.ErrorCode.UserCancelled) {
      if (requesting === sku || states.get(sku) === 'pending') setState(sku, 'cancelled');
    } else if (requesting === sku) {
      setState(sku, 'failed');
    }
    if (requesting === sku) requesting = undefined;
  }

  async function connect() {
    connecting = store.initConnection();
    connected = await connecting;
    if (!connected || !current()) return;
    subscriptions.push(
      store.purchaseUpdatedListener((purchase) => {
        void reconcile(purchase).catch(retryOnResume);
      }),
      store.purchaseErrorListener((error) => {
        handlePurchaseError(error.productId ?? requesting, error.code);
      }),
    );
    publish();
  }

  async function syncPurchases(manual = false) {
    if (!current()) return;
    if (loading) {
      if (manual) throw new Error('Purchase sync in progress');
      return;
    }
    loading = true;
    publish();
    try {
      if (!connected) await connect();
      if (!current()) return;
      if (!connected) throw new Error('Store connection failed');
      // App Store 인증창은 사용자가 직접 복원을 요청했을 때만 허용한다.
      if (manual && platform === 'APP_STORE' && !(await store.syncIOS())) {
        throw new Error('Purchase sync failed');
      }
      if (current()) {
        await reconcile(undefined, manual);
        needsRecovery = false;
      }
    } finally {
      loading = false;
      publish();
    }
  }

  async function resume() {
    if (!current() || loading || processing.size) return;
    const id = ++resumeId;
    const previous = accountRefresh;
    if (needsRecovery || requesting || [...states.keys()].some(unresolved)) {
      await syncPurchases().catch(retryOnResume);
    }
    // 거래 처리로 계정을 갱신했다면 별도 권한 조회는 필요 없다.
    if (!current() || previous !== accountRefresh) return;
    const result = await billingApi.entitlements(session, cancel.signal);
    if (!current() || id !== resumeId || previous !== accountRefresh || processing.size) return;
    updateAdFree(session, result.isAdFree);
    const owned = account?.ownedProductCodes;
    if (
      owned &&
      (result.ownedProductCodes.length !== owned.length ||
        result.ownedProductCodes.some((code, i) => code !== owned[i]))
    ) {
      await refreshAccount();
    }
  }

  function unresolved(sku: string) {
    const state = states.get(sku);
    return state === 'pending' || state === 'verifying' || state === 'retry';
  }

  function visibleProducts() {
    // 광고 단품과 팩은 결제 대기 중 서로 중복 구매할 수 없다.
    const pending = products.find(
      (item) => isSupporterProduct(item.productCode) && unresolved(item.storeSku),
    );
    return pending
      ? products.filter((item) => item === pending || !isSupporterProduct(item.productCode))
      : products;
  }

  function available() {
    const owned = new Set(account?.ownedProductCodes);
    return visibleProducts().filter(
      (item) => !unresolved(item.storeSku) && !owned.has(item.productCode),
    );
  }

  async function offers() {
    if (!current()) return [];
    const snapshot = new Map<string, StoreProduct>();
    listed = snapshot;
    const candidates = available();
    if (!candidates.length) return [];
    const skus = candidates.map((product) => product.storeSku);
    const listings = await store.fetchProducts({ skus, type: 'in-app' });
    if (!current() || listed !== snapshot) return [];
    const bySku = new Map(listings?.map((item) => [item.id, item]));
    return candidates.flatMap((product) => {
      const { productCode, storeSku, itemIds } = product;
      const offer = bySku.get(storeSku);
      if (offer?.type !== 'in-app' || !offer.displayPrice?.trim() || !offer.currency?.trim())
        return [];
      const name = offer.displayName?.trim() || offer.title?.trim() || product.name;
      snapshot.set(storeSku, product);
      return [
        {
          storeSku,
          productCode,
          name,
          itemIds,
          ...(product.paidCurrencyAmount ? { paidCurrencyAmount: product.paidCurrencyAmount } : {}),
          displayPrice: offer.displayPrice,
          currency: offer.currency,
        },
      ];
    });
  }

  async function purchase(sku: string, offer?: StoreOffer) {
    const displayed = listed.get(sku);
    if (!current() || requesting || processing.size || loading || unresolved(sku) || !displayed)
      return;
    requesting = sku;
    setState(sku, 'requesting');
    try {
      await refreshAccount();
      if (!account || !current() || requesting !== sku) return;
      const product = available().find((item) => item.storeSku === sku);
      if (
        !product ||
        product.productCode !== displayed.productCode ||
        product.name !== displayed.name ||
        product.paidCurrencyAmount !== displayed.paidCurrencyAmount ||
        product.itemIds.length !== displayed.itemIds.length ||
        product.itemIds.some((id, index) => id !== displayed.itemIds[index])
      ) {
        requesting = undefined;
        if (listed.get(sku) === displayed) listed.delete(sku);
        setState(sku);
        return;
      }
      if (offer) {
        const listings = await store.fetchProducts({ skus: [sku], type: 'in-app' });
        if (!current() || requesting !== sku) return;
        const latest = listings?.find((item) => item.id === sku && item.type === 'in-app');
        if (
          latest?.displayPrice !== offer.displayPrice ||
          latest?.currency !== offer.currency ||
          offer.productCode !== product.productCode ||
          offer.paidCurrencyAmount !== product.paidCurrencyAmount ||
          offer.itemIds.length !== product.itemIds.length ||
          offer.itemIds.some((id, index) => id !== product.itemIds[index])
        ) {
          requesting = undefined;
          listed.delete(sku);
          setState(sku, 'failed');
          return;
        }
      }
      await store.requestPurchase({
        type: 'in-app',
        request: {
          apple: { sku, appAccountToken: account.accountUuid },
          google: { skus: [sku], obfuscatedAccountId: account.accountUuid },
        },
      });
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      handlePurchaseError(sku, code);
      throw new Error('Purchase request failed');
    }
  }

  const started = previousClose
    .then(async () => {
      if (!current()) return;
      // Keep the native module out of disabled builds and local fixture sessions.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      store = require('expo-iap') as typeof import('expo-iap');
      let background = AppState.currentState === 'background';
      subscriptions.push(
        AppState.addEventListener('change', (state) => {
          if (state === 'background') background = true;
          if (state !== 'active' || !background) return;
          background = false;
          void resume().catch(retryOnResume);
        }),
      );
      await syncPurchases();
    })
    .catch(retryOnResume);

  function loadCatalog() {
    void started
      .then(async () => {
        if (!current()) return;
        await ensureAccount();
        if (!connected) retryOnResume();
      })
      .catch(retryOnResume);
  }

  async function close() {
    cancel.abort();
    subscriptions.forEach((subscription) => subscription.remove());
    await started;
    if (await connecting?.catch(() => false)) await store.endConnection().catch(() => {});
  }

  return { close, loadCatalog };
}
