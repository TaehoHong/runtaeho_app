import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as iap from 'expo-iap';
import { AppState, Platform } from 'react-native';
import { isSessionCurrent } from '~/features/auth/stores/authStore';
import { avatarService } from '~/features/avatar/api/avatarApi';
import { createUser } from '~/features/user/models/User';
import { useUserStore } from '~/stores/user/userStore';
import { AuthRouteContext } from '~/providers/AuthProvider';
import { apiClient } from '~/services/api/client';
import { queryClient } from '~/services/queryClient';
import { useAppStore } from '~/stores/app/appStore';
import StoreRoute from '../../../../app/user/store';
import { useRunningBackgrounds } from '~/features/avatar/hooks/useRunningBackgrounds';
import { BillingProvider, useBilling } from '../BillingProvider';
import { billingApi } from '../api/billingApi';
import type { BillingSession } from '../services/purchaseSession';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => require('react').useEffect(effect, [effect]),
  Redirect: () => null,
  router: { back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('~/qa/config', () => ({ UI_QA_ENABLED: false }));
jest.mock('~/providers/AuthProvider', () => ({
  AuthRouteContext: require('react').createContext('loading'),
}));
jest.mock('~/features/auth/stores/authStore', () => ({
  isSessionCurrent: jest.fn(),
  useAuthStore: (select: (state: { sessionGeneration: number }) => number) =>
    select({ sessionGeneration: 2 }),
}));
jest.mock('~/features/avatar/api/avatarApi', () => ({
  avatarService: { getMainAvatar: jest.fn(), getCatalogItems: jest.fn(), purchaseItems: jest.fn() },
}));
jest.mock('../api/billingApi', () => ({
  billingApi: { me: jest.fn(), entitlements: jest.fn(), verify: jest.fn() },
}));
jest.mock('expo-iap', () => ({
  ErrorCode: {
    Pending: 'pending',
    DeferredPayment: 'deferred-payment',
    UserCancelled: 'user-cancelled',
  },
  initConnection: jest.fn(),
  syncIOS: jest.fn(),
  endConnection: jest.fn(),
  getPendingTransactionsIOS: jest.fn(),
  getAvailablePurchases: jest.fn(),
  finishTransaction: jest.fn(),
  fetchProducts: jest.fn(),
  requestPurchase: jest.fn(),
  purchaseUpdatedListener: jest.fn(),
  purchaseErrorListener: jest.fn(),
}));

const api = jest.mocked(billingApi);
const store = jest.mocked(iap);
const accountUuid = '4a64d4ea-d136-4230-bccc-6b237fc466de';
const session = { userId: 1, generation: 2 };
const product = {
  platform: 'APP_STORE' as const,
  storeSku: 'sku',
  productCode: 'code',
  name: '테스트',
  itemIds: [1, 2],
};
const purchase = {
  id: '123',
  productId: 'sku',
  transactionId: '123',
  purchaseState: 'purchased',
  appAccountToken: accountUuid,
  store: 'apple',
  environmentIOS: 'Sandbox',
} as iap.PurchaseIOS;
let billing: BillingSession | null;
const catalog = jest.mocked(avatarService.getCatalogItems);
function backgroundPage(isOwned: boolean, name = 'golden-han') {
  return {
    content: [
      {
        id: 57,
        itemType: { id: 5, name: 'BACKGROUND' },
        name,
        isOwned,
        filePath: 'assets/character/scene/',
        unityFilePath: '',
        point: 0,
      },
    ],
    cursor: 57,
    hasNext: false,
  };
}

let selectedBackground: string | undefined;
function SelectedBackground() {
  const hasSelection = useUserStore((state) => !!state.runningBackground);
  selectedBackground = useRunningBackgrounds(hasSelection).selected?.itemName;
  return null;
}

function Consumer() {
  billing = useBilling();
  return null;
}

function mountStore() {
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'Test' }) });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthRouteContext.Provider value="app">
        <BillingProvider>
          <Consumer />
          <SelectedBackground />
          <StoreRoute />
        </BillingProvider>
      </AuthRouteContext.Provider>
    </QueryClientProvider>,
  );
}
function mount(route: 'terms' | 'app' = 'app') {
  return render(
    <AuthRouteContext.Provider value={route}>
      <BillingProvider>
        <Consumer />
      </BillingProvider>
    </AuthRouteContext.Provider>,
  );
}

const originalEnvironment = process.env.EXPO_PUBLIC_ENV;

beforeEach(() => {
  process.env.EXPO_PUBLIC_ENV = 'develop';
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.mocked(isSessionCurrent).mockReturnValue(true);
  useAppStore.getState().setAuthenticatedNavigationSession(session);
  jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { balance: 100 } });
  catalog.mockResolvedValue({ content: [], cursor: null, hasNext: false });
  api.entitlements.mockResolvedValue({ isAdFree: false, ownedProductCodes: [] });
  api.me.mockResolvedValue({
    accountUuid,
    products: [product],
    isAdFree: false,
    ownedProductCodes: [],
  });
  api.verify.mockResolvedValue({ status: 'GRANTED', productCode: 'code' });
  store.initConnection.mockResolvedValue(true);
  store.syncIOS.mockResolvedValue(true);
  store.endConnection.mockResolvedValue(true);
  store.getPendingTransactionsIOS.mockResolvedValue([]);
  store.getAvailablePurchases.mockResolvedValue([]);
  store.purchaseUpdatedListener.mockReturnValue({ remove: jest.fn() });
  store.purchaseErrorListener.mockReturnValue({ remove: jest.fn() });
  store.requestPurchase.mockResolvedValue(null);
});

afterEach(() => {
  process.env.EXPO_PUBLIC_ENV = originalEnvironment;
  jest.restoreAllMocks();
  jest.clearAllMocks();
  queryClient.clear();
  useUserStore.setState({
    currentUser: null,
    runningBackground: null,
    avatarId: 0,
    equippedItems: {},
    hairColor: '',
  });
});

test('terms and production never open the test integration', async () => {
  const terms = await mount('terms');
  await terms.unmount();
  process.env.EXPO_PUBLIC_ENV = 'production';
  await mount();
  expect(store.initConnection).not.toHaveBeenCalled();
  expect(api.me).not.toHaveBeenCalled();
});

test('unfinished Apple transaction is verified once before finish, without another purchase', async () => {
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  store.getAvailablePurchases.mockResolvedValue([purchase]);
  await mount();
  await waitFor(() => expect(store.finishTransaction).toHaveBeenCalledTimes(1));
  expect(api.verify).toHaveBeenCalledTimes(1);
  expect(api.verify).toHaveBeenCalledWith(
    session,
    { platform: 'APP_STORE', proof: '123', storeSku: 'sku', restore: true },
    expect.anything(),
  );
  expect(store.finishTransaction).toHaveBeenCalledWith({ purchase, isConsumable: false });
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('Apple finishes a verified top up as consumable without adding permanent ownership', async () => {
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  api.verify.mockResolvedValue({ status: 'GRANTED', productCode: 'code', isConsumable: true });
  api.me.mockResolvedValue({
    accountUuid,
    products: [{ ...product, itemIds: [], paidCurrencyAmount: 100 }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  await mount();
  await waitFor(() =>
    expect(store.finishTransaction).toHaveBeenCalledWith({ purchase, isConsumable: true }),
  );
  expect(billing!.ownedProductCodes).toEqual([]);
});

test('other account, pending, and Xcode transactions cannot reach the backend', async () => {
  store.getPendingTransactionsIOS.mockResolvedValue([
    { ...purchase, appAccountToken: 'unknown' },
    { ...purchase, purchaseState: 'pending' },
    { ...purchase, environmentIOS: 'Xcode' },
  ]);
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  expect(api.verify).not.toHaveBeenCalled();
  expect(store.finishTransaction).not.toHaveBeenCalled();
});

test('Google restore leaves approval to the server', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  store.getAvailablePurchases.mockResolvedValue([
    {
      productId: 'sku',
      purchaseToken: 'proof',
      obfuscatedAccountIdAndroid: accountUuid,
      store: 'google',
      purchaseState: 'purchased',
    } as iap.PurchaseAndroid,
  ]);
  await mount();
  await waitFor(() =>
    expect(api.verify).toHaveBeenCalledWith(
      session,
      { platform: 'GOOGLE_PLAY', proof: 'proof', storeSku: 'sku', restore: true },
      expect.anything(),
    ),
  );
  await act(async () => billing!.restore());
  expect(store.syncIOS).not.toHaveBeenCalled();
  expect(store.finishTransaction).not.toHaveBeenCalled();
});

test('foreground recovers a failed verification but never finishes pending results', async () => {
  const state = jest.spyOn(AppState, 'addEventListener');
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  api.verify
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ productCode: 'code', status: 'PENDING' });
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  const wake = state.mock.calls.find(([type]) => type === 'change')![1];
  await act(async () => {
    wake('background');
    wake('active');
  });
  await waitFor(() => expect(store.getPendingTransactionsIOS).toHaveBeenCalledTimes(2));
  expect(store.finishTransaction).not.toHaveBeenCalled();
  await act(async () => {
    wake('background');
    wake('active');
  });
  await waitFor(() => expect(store.finishTransaction).toHaveBeenCalledTimes(1));
});

test('session changes during verification cannot finish the previous transaction', async () => {
  let complete!: () => void;
  api.verify.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve({ productCode: 'code', status: 'GRANTED' });
      }),
  );
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  const tree = await mount();
  await waitFor(() => expect(api.verify).toHaveBeenCalled());
  jest.mocked(isSessionCurrent).mockReturnValue(false);
  await tree.unmount();
  complete();
  await waitFor(() => expect(store.endConnection).toHaveBeenCalled());
  expect(store.finishTransaction).not.toHaveBeenCalled();
});

test('a single explicit purchase uses the mapped sku and account uuid', async () => {
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
  ]);
  await mount();
  await waitFor(() => expect(billing).toBeTruthy());
  await act(async () => billing!.purchase('sku'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
  expect(await billing!.offers()).toEqual([
    {
      storeSku: 'sku',
      productCode: 'code',
      name: '테스트',
      itemIds: [1, 2],
      displayPrice: '$1',
      currency: 'USD',
    },
  ]);
  await billing!.purchase('unknown');
  await act(async () => {
    await Promise.all([billing!.purchase('sku'), billing!.purchase('sku')]);
  });
  expect(store.requestPurchase).toHaveBeenCalledTimes(1);
  expect(store.requestPurchase).toHaveBeenCalledWith({
    type: 'in-app',
    request: {
      apple: { sku: 'sku', appAccountToken: accountUuid },
      google: { skus: ['sku'], obfuscatedAccountId: accountUuid },
    },
  });
});

test('manual restore reports verification failure and leaves the transaction unfinished', async () => {
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  api.verify.mockRejectedValueOnce(new Error('private receipt'));
  await act(async () => {
    await expect(billing!.restore()).rejects.toThrow('Purchase verification pending');
  });
  expect(store.finishTransaction).not.toHaveBeenCalled();
});

test.each(['ios', 'android'] as const)('ordinary %s resumes read only entitlements', async (os) => {
  jest.replaceProperty(Platform, 'OS', os);
  const state = jest.spyOn(AppState, 'addEventListener');
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'owner', isAdFree: true }) });
  store.getAvailablePurchases.mockResolvedValue([
    {
      productId: 'sku',
      purchaseToken: 'already-acknowledged',
      obfuscatedAccountIdAndroid: accountUuid,
      store: 'google',
      purchaseState: 'purchased',
      isAcknowledgedAndroid: true,
    } as iap.PurchaseAndroid,
  ]);
  api.entitlements.mockRejectedValueOnce(new Error('offline'));
  await render(
    <AuthRouteContext.Provider value="app">
      <BillingProvider />
    </AuthRouteContext.Provider>,
  );
  await waitFor(() => expect(store.initConnection).toHaveBeenCalledTimes(1));
  const wake = state.mock.calls.find(([type]) => type === 'change')![1];
  await act(async () => {
    wake('inactive');
    wake('active');
  });
  expect(api.entitlements).not.toHaveBeenCalled();
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      wake('background');
      wake('active');
      wake('active');
    });
    expect(useUserStore.getState().currentUser?.isAdFree).toBe(i === 0);
  }
  expect(api.entitlements).toHaveBeenCalledTimes(3);
  expect(api.verify).not.toHaveBeenCalled();
  expect(api.me).not.toHaveBeenCalled();
  expect(store.getAvailablePurchases).toHaveBeenCalledTimes(os === 'android' ? 1 : 0);
  expect(store.getPendingTransactionsIOS).toHaveBeenCalledTimes(os === 'ios' ? 1 : 0);
});

test('a store outage cannot prevent the server from restoring ad removal on resume', async () => {
  const state = jest.spyOn(AppState, 'addEventListener');
  useUserStore.setState({
    currentUser: createUser({ id: 1, nickname: 'runner', isAdFree: false }),
  });
  store.initConnection.mockResolvedValue(false);
  api.entitlements.mockResolvedValue({ isAdFree: true, ownedProductCodes: ['SUPPORTER_PACK'] });
  await render(
    <AuthRouteContext.Provider value="app">
      <BillingProvider />
    </AuthRouteContext.Provider>,
  );
  await waitFor(() => expect(store.initConnection).toHaveBeenCalledTimes(1));
  const wake = state.mock.calls.find(([type]) => type === 'change')![1];
  await act(async () => {
    wake('background');
    wake('active');
  });
  expect(useUserStore.getState().currentUser?.isAdFree).toBe(true);
  expect(api.me).not.toHaveBeenCalled();
  expect(api.verify).not.toHaveBeenCalled();
});

test('a previous session cannot apply an entitlement read to another user', async () => {
  const state = jest.spyOn(AppState, 'addEventListener');
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'owner' }) });
  let release!: () => void;
  api.entitlements.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve({ isAdFree: true, ownedProductCodes: ['SUPPORTER_PACK'] });
      }),
  );
  const tree = await render(
    <AuthRouteContext.Provider value="app">
      <BillingProvider />
    </AuthRouteContext.Provider>,
  );
  await waitFor(() => expect(store.initConnection).toHaveBeenCalled());
  const wake = state.mock.calls.find(([type]) => type === 'change')![1];
  await act(async () => {
    wake('background');
    wake('active');
  });
  await tree.unmount();
  useUserStore.setState({ currentUser: createUser({ id: 2, nickname: 'other' }) });
  await act(async () => release());
  expect(useUserStore.getState().currentUser?.isAdFree).toBe(false);
  expect(api.me).not.toHaveBeenCalled();
});

test('a refund refreshes a loaded store once without re-verifying the paid transaction', async () => {
  const state = jest.spyOn(AppState, 'addEventListener');
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'owner', isAdFree: true }) });
  const owned = { isAdFree: true, ownedProductCodes: ['AD_REMOVAL'] };
  api.me.mockResolvedValueOnce({ accountUuid, products: [], ...owned });
  api.entitlements.mockResolvedValueOnce(owned);
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  const wake = state.mock.calls.find(([type]) => type === 'change')![1];
  const resume = async () => {
    wake('background');
    wake('active');
  };
  await act(resume);
  expect(api.me).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().currentUser?.isAdFree).toBe(true);
  await act(resume);
  await waitFor(() => expect(billing?.ownedProductCodes).toEqual([]));
  expect(useUserStore.getState().currentUser?.isAdFree).toBe(false);
  expect(api.me).toHaveBeenCalledTimes(2);
  expect(api.verify).not.toHaveBeenCalled();
  expect(store.getAvailablePurchases).not.toHaveBeenCalled();
});

test('a development session connects without a billing switch', async () => {
  await mount();
  await waitFor(() => expect(store.initConnection).toHaveBeenCalledTimes(1));
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('only manual restore asks the App Store to sync and a failed sync cannot report success', async () => {
  const appState = jest.spyOn(AppState, 'addEventListener');
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  const wake = appState.mock.calls.find(([type]) => type === 'change')![1];
  await act(async () => {
    wake('background');
    wake('active');
  });
  await waitFor(() => expect(api.entitlements).toHaveBeenCalledTimes(1));
  expect(store.syncIOS).not.toHaveBeenCalled();
  store.syncIOS.mockResolvedValueOnce(false);
  await act(async () => {
    await expect(billing!.restore()).rejects.toThrow();
  });
  expect(store.getAvailablePurchases).not.toHaveBeenCalled();
  await act(async () => billing!.restore());
  expect(store.syncIOS).toHaveBeenCalledTimes(2);
  expect(store.getAvailablePurchases).toHaveBeenCalledTimes(1);
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('restoring several purchases refreshes ownership once after the batch and deduplicates proofs', async () => {
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  api.me.mockClear();
  const second = { ...purchase, id: '124', transactionId: '124', productId: 'other' };
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  store.getAvailablePurchases.mockResolvedValue([purchase, second, second]);
  await act(async () => billing!.restore());
  expect(api.verify).toHaveBeenCalledTimes(2);
  expect(store.finishTransaction).toHaveBeenCalledTimes(1);
  expect(api.me).toHaveBeenCalledTimes(1);
  expect(api.me.mock.invocationCallOrder[0]).toBeGreaterThan(
    api.verify.mock.invocationCallOrder[1]!,
  );
});

test('a failed Apple finish still refreshes granted ownership and is retried without repurchase', async () => {
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  store.finishTransaction.mockRejectedValueOnce(new Error('store unavailable'));
  api.me.mockClear();
  await act(async () => {
    await expect(billing!.restore()).rejects.toThrow('Purchase verification pending');
  });
  expect(api.me).toHaveBeenCalledTimes(1);
  await act(async () => billing!.restore());
  expect(store.finishTransaction).toHaveBeenCalledTimes(2);
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test.each(['native', 'deferred', 'rejected', 'server', 'failed'])(
  'a %s purchase cannot be requested again before recovery',
  async (state) => {
    store.fetchProducts.mockResolvedValue([
      { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
    ]);
    await mount();
    await waitFor(() => expect(billing?.isSyncing).toBe(false));
    await billing!.offers();
    if (state === 'rejected') {
      store.requestPurchase.mockRejectedValueOnce({ code: iap.ErrorCode.Pending });
      await act(async () => {
        await expect(billing!.purchase('sku')).rejects.toThrow('Purchase request failed');
      });
    } else {
      await act(async () => billing!.purchase('sku'));
    }
    const update = store.purchaseUpdatedListener.mock.calls[0]![0];
    const error = store.purchaseErrorListener.mock.calls[0]![0];
    await act(async () => {
      if (state === 'rejected') return;
      if (state === 'deferred') {
        error({ productId: 'sku', code: iap.ErrorCode.DeferredPayment } as iap.ExpoPurchaseError);
      } else if (state === 'native') {
        update({ ...purchase, purchaseState: 'pending' });
      } else {
        if (state === 'failed') api.verify.mockRejectedValueOnce(new Error('connection lost'));
        else api.verify.mockResolvedValueOnce({ status: 'PENDING', productCode: 'code' });
        update(purchase);
      }
    });
    await waitFor(() =>
      expect(billing!.purchaseStates.get('sku')).toBe(state === 'failed' ? 'retry' : 'pending'),
    );
    await act(async () => billing!.purchase('sku'));
    expect(store.requestPurchase).toHaveBeenCalledTimes(1);
    expect(await billing!.offers()).toEqual([]);
    expect(store.finishTransaction).not.toHaveBeenCalled();
    if (state === 'native' || state === 'deferred') expect(api.verify).not.toHaveBeenCalled();

    store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
    api.me.mockResolvedValue({
      accountUuid,
      products: [],
      isAdFree: false,
      ownedProductCodes: ['code'],
    });
    await act(async () => billing!.restore());
    expect(billing!.purchaseStates.has('sku')).toBe(false);
    expect(billing!.ownedProductCodes).toEqual(['code']);
    expect(store.finishTransaction).toHaveBeenCalledTimes(1);
    expect(store.requestPurchase).toHaveBeenCalledTimes(1);
  },
);

test('cancellation makes the same product available and a refund refreshes avatar data', async () => {
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  api.me.mockResolvedValue({
    accountUuid,
    products: [product],
    isAdFree: false,
    ownedProductCodes: ['code'],
  });
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  expect(await billing!.offers()).toEqual([]);
  api.me.mockResolvedValue({
    accountUuid,
    products: [product],
    isAdFree: false,
    ownedProductCodes: [],
  });
  expect(billing!.ownedProductCodes).toEqual(['code']);
  await act(async () => billing!.restore());
  expect(billing!.ownedProductCodes).toEqual([]);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['avatar'] });
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
  ]);
  await billing!.offers();
  await act(async () => billing!.purchase('sku'));
  const error = store.purchaseErrorListener.mock.calls[0]![0];
  await act(async () => {
    error({ productId: 'sku', code: iap.ErrorCode.UserCancelled } as iap.ExpoPurchaseError);
  });
  expect(billing!.purchaseStates.get('sku')).toBe('cancelled');
  await act(async () => billing!.purchase('sku'));
  expect(billing!.purchaseStates.get('sku')).toBe('requesting');
  expect(store.requestPurchase).toHaveBeenCalledTimes(2);
  expect(store.finishTransaction).not.toHaveBeenCalled();
});

test('a refund refreshes the saved outfit even after the billing cache expires', async () => {
  useUserStore.setState({ avatarId: 7, hairColor: '#123456' });
  const avatar = jest.mocked(avatarService.getMainAvatar);
  avatar.mockResolvedValueOnce({ id: 7, userId: 1, isMain: true, hairColor: '#654321', items: [] });
  api.me.mockResolvedValueOnce({
    accountUuid,
    products: [],
    isAdFree: false,
    ownedProductCodes: ['retired'],
  });
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  expect(avatar).not.toHaveBeenCalled();
  queryClient.removeQueries({ queryKey: ['billing'] });
  await act(async () => billing!.restore());
  await waitFor(() => expect(useUserStore.getState().hairColor).toBe('#654321'));
  expect(avatar).toHaveBeenCalledWith(session);
  expect(billing!.ownedProductCodes).toEqual([]);
  await act(async () => billing!.restore());
  expect(avatar).toHaveBeenCalledTimes(1);
});

test('a listing needs a store price and the displayed mapping must still be on sale at checkout', async () => {
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  const listing = { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product;
  store.fetchProducts.mockResolvedValueOnce([{ ...listing, displayPrice: ' ' }]);
  expect(await billing!.offers()).toEqual([]);
  await act(async () => billing!.purchase('sku'));
  store.fetchProducts.mockResolvedValueOnce([listing]);
  expect(await billing!.offers()).toHaveLength(1);
  api.me.mockResolvedValueOnce({
    accountUuid,
    products: [{ ...product, productCode: 'changed' }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  await act(async () => billing!.purchase('sku'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
  expect(billing!.purchaseStates.has('sku')).toBe(false);
});

test('the developer store reconnects and keeps restore available when the catalog is empty', async () => {
  store.initConnection.mockResolvedValueOnce(false);
  api.me.mockResolvedValue({ accountUuid, products: [], isAdFree: false, ownedProductCodes: [] });
  const view = await mountStore();
  fireEvent.press(await view.findByText('다시 시도'));
  await view.findByText('판매 중인 상품이 없어요.');
  expect(store.fetchProducts).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('구매 내역 복원'));
  await view.findByText('구매 내역을 확인했어요.');
  expect(store.syncIOS).toHaveBeenCalledTimes(1);
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('a cancelled pending purchase loads a new price before allowing checkout', async () => {
  api.me.mockResolvedValue({
    accountUuid,
    products: [{ ...product, productCode: 'STAR_30', paidCurrencyAmount: 30, itemIds: [] }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  store.getPendingTransactionsIOS.mockResolvedValueOnce([
    { ...purchase, purchaseState: 'pending' },
  ]);
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
  ]);
  const view = await mountStore();
  await view.findByText('결제 대기 중');
  expect(store.fetchProducts).not.toHaveBeenCalled();
  const error = store.purchaseErrorListener.mock.calls[0]![0];
  await act(async () => {
    error({ productId: 'sku', code: iap.ErrorCode.UserCancelled } as iap.ExpoPurchaseError);
  });
  fireEvent.press(await view.findByLabelText('빕 30개 구매 $1'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
  fireEvent.press(await view.findByText('$1에 구매하기'));
  await waitFor(() => expect(store.requestPurchase).toHaveBeenCalledTimes(1));
});

test('point and bib backgrounds stay in the avatar catalog', async () => {
  const page = backgroundPage(false);
  catalog.mockResolvedValue({
    ...page,
    content: [
      {
        ...page.content[0]!,
        purchaseMethod: 'POINT_OR_PAID_CURRENCY',
        point: 500,
        paidCurrencyPrice: 25,
      },
    ],
  });
  api.me.mockResolvedValue({ accountUuid, products: [], isAdFree: false, ownedProductCodes: [] });
  const view = await mountStore();
  await view.findByText('판매 중인 상품이 없어요.');
  expect(view.queryByText('황금빛 한강')).toBeNull();
  expect(view.queryByText('500 P')).toBeNull();
  expect(avatarService.purchaseItems).not.toHaveBeenCalled();
});

test('a background needs its own purchase and stays selectable after delisting until refunded', async () => {
  const river = {
    ...product,
    name: '한강 야경',
    productCode: 'BACKGROUND_HAN_NIGHT',
    itemIds: [57],
  };
  const pack = {
    ...product,
    storeSku: 'pack',
    productCode: 'SUPPORTER_PACK',
    name: '태호군 서포터 팩',
    itemIds: [],
  };
  const account = {
    accountUuid,
    products: [pack, river],
    isAdFree: true,
    ownedProductCodes: [pack.productCode],
  };
  catalog.mockResolvedValue(backgroundPage(false, 'han-night'));
  api.me.mockResolvedValue(account);
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
  ]);
  const view = await mountStore();
  const button = await view.findByLabelText('한강 야경 구매 $1');
  expect(view.queryByText('러닝 배경으로 사용')).toBeNull();
  expect(store.fetchProducts).toHaveBeenCalledWith({ skus: ['sku'], type: 'in-app' });
  fireEvent.press(button);
  fireEvent.press(await view.findByText('$1에 구매하기'));
  await waitFor(() => expect(store.requestPurchase).toHaveBeenCalledTimes(1));
  const update = store.purchaseUpdatedListener.mock.calls[0]![0];
  await act(async () => update({ ...purchase, purchaseState: 'pending' }));
  await view.findByText('결제 대기 중');
  expect(view.queryByLabelText('한강 야경 구매 $1')).toBeNull();
  expect(catalog).toHaveBeenCalledWith(
    expect.objectContaining({ itemTypeId: 5 }),
    session,
    expect.anything(),
  );
  catalog.mockResolvedValue(backgroundPage(true, 'han-night'));
  api.verify.mockResolvedValueOnce({ status: 'GRANTED', productCode: river.productCode });
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: true,
    ownedProductCodes: [pack.productCode, river.productCode],
  });
  await act(async () => update(purchase));
  fireEvent.press(await view.findByLabelText('한강 야경 배경 사용'));
  await view.findByText('사용 중');
  expect(selectedBackground).toBe('han-night');
  expect(useUserStore.getState().runningBackground).toEqual({ userId: 1, itemId: 57 });
  fireEvent.press(view.getByText('기본 한강으로 변경'));
  expect(selectedBackground).toBeUndefined();
  fireEvent.press(view.getByLabelText('한강 야경 배경 사용'));
  catalog.mockResolvedValue(backgroundPage(false, 'han-night'));
  api.me.mockResolvedValue({ ...account, products: [] });
  fireEvent.press(view.getByText('구매 내역 복원'));
  await view.findByText('구매 내역을 확인했어요.');
  await waitFor(() => expect(selectedBackground).toBeUndefined());
  expect(view.queryByText('한강 야경')).toBeNull();
  expect(view.getByText('태호군 서포터 팩')).toBeTruthy();
  expect(store.requestPurchase).toHaveBeenCalledTimes(1);
});

test('a selection saved by another user is ignored even when both own the same scene', async () => {
  useUserStore.setState({ runningBackground: { userId: 2, itemId: 57 } });
  catalog.mockResolvedValue(backgroundPage(true, 'hero-city'));
  api.me.mockResolvedValue({ accountUuid, products: [], isAdFree: false, ownedProductCodes: [] });
  const view = await mountStore();
  await view.findByText('판매 중인 상품이 없어요.');
  expect(view.queryByText('히어로 시티')).toBeNull();
  expect(selectedBackground).toBeUndefined();
});

test('a product code alone cannot unlock a missing background item', async () => {
  useUserStore.setState({ runningBackground: { userId: 1, itemId: 57 } });
  catalog.mockResolvedValue(backgroundPage(false, 'han-night'));
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: false,
    ownedProductCodes: ['BACKGROUND_HAN_NIGHT'],
  });
  const view = await mountStore();
  await waitFor(() => expect(billing?.ownedProductCodes).toContain('BACKGROUND_HAN_NIGHT'));
  expect(selectedBackground).toBeUndefined();
  expect(view.queryByText('러닝 배경으로 사용')).toBeNull();
});

test('a previously granted item can be used without a purchase or a second payment', async () => {
  let complete!: (value: ReturnType<typeof backgroundPage>) => void;
  catalog.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  api.me.mockResolvedValue({
    accountUuid,
    products: [{ ...product, productCode: 'BACKGROUND_HAN_NIGHT', itemIds: [57] }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  const view = await mountStore();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  expect(view.queryByText('테스트')).toBeNull();
  await act(async () => complete(backgroundPage(true, 'han-night')));
  fireEvent.press(await view.findByLabelText('한강 야경 배경 사용'));
  expect(selectedBackground).toBe('han-night');
  expect(view.queryByText('테스트')).toBeNull();
  expect(store.fetchProducts).not.toHaveBeenCalled();
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('a purchase cannot use a displayed price for changed bundle contents', async () => {
  const bundle = {
    platform: 'APP_STORE' as const,
    productCode: 'test.bundle',
    storeSku: 'bundle',
    name: '테스트 묶음',
    itemIds: [12, 25],
  };
  api.me.mockResolvedValueOnce({
    accountUuid,
    products: [bundle],
    isAdFree: false,
    ownedProductCodes: [],
  });
  store.fetchProducts.mockResolvedValue([
    {
      type: 'in-app',
      id: 'bundle',
      displayName: 'テストセット',
      displayPrice: '¥100',
      currency: 'JPY',
    } as iap.Product,
  ]);
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  expect(await billing!.offers()).toEqual([
    {
      storeSku: 'bundle',
      productCode: 'test.bundle',
      name: 'テストセット',
      itemIds: [12, 25],
      displayPrice: '¥100',
      currency: 'JPY',
    },
  ]);
  api.me.mockResolvedValueOnce({
    accountUuid,
    products: [{ ...bundle, itemIds: [12, 30] }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  await act(async () => billing!.purchase('bundle'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
  expect(billing!.purchaseStates.has('bundle')).toBe(false);
});

test('a restore publishes verification progress and never restarts checkout on a lost account response', async () => {
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '$1', currency: 'USD' } as iap.Product,
  ]);
  await billing!.offers();
  let verified!: () => void;
  api.verify.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        verified = () => resolve({ status: 'GRANTED', productCode: 'code' });
      }),
  );
  store.getPendingTransactionsIOS.mockResolvedValue([purchase]);
  let restoring!: Promise<void>;
  await act(async () => {
    restoring = billing!.restore();
  });
  await waitFor(() => expect(billing!.purchaseStates.get('sku')).toBe('verifying'));
  expect(billing!.isSyncing).toBe(true);
  api.me.mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    verified();
    await expect(restoring).rejects.toThrow();
  });
  expect(billing!.isSyncing).toBe(false);
  expect(billing!.purchaseStates.get('sku')).toBe('retry');
  await act(async () => billing!.purchase('sku'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: false,
    ownedProductCodes: ['code'],
  });
  store.getPendingTransactionsIOS.mockResolvedValue([]);
  await act(async () => billing!.restore());
  expect(billing!.ownedProductCodes).toEqual(['code']);
  expect(billing!.purchaseStates.has('sku')).toBe(false);
});

test('a late foreground response cannot undo a newly verified purchase', async () => {
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'owner', isAdFree: false }) });
  const appState = jest.spyOn(AppState, 'addEventListener');
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  const wake = appState.mock.calls.find(([type]) => type === 'change')![1];
  let release!: () => void;
  api.entitlements.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve({ isAdFree: false, ownedProductCodes: [] });
      }),
  );
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: true,
    ownedProductCodes: ['AD_REMOVAL'],
  });
  await act(async () => {
    wake('background');
    wake('active');
  });
  await act(async () => {
    store.purchaseUpdatedListener.mock.calls[0]![0](purchase);
  });
  await waitFor(() => expect(store.finishTransaction).toHaveBeenCalled());
  await waitFor(() => expect(billing!.ownedProductCodes).toEqual(['AD_REMOVAL']));
  await act(async () => release());
  expect(useUserStore.getState().currentUser?.isAdFree).toBe(true);
  expect(billing!.purchaseStates.has('sku')).toBe(false);
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('ending the session during App Store authentication stops all subsequent store reads', async () => {
  let resume!: (value: boolean) => void;
  store.syncIOS.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resume = resolve;
      }),
  );
  const tree = await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  let restoring!: Promise<void>;
  await act(async () => {
    restoring = billing!.restore();
  });
  await waitFor(() => expect(store.syncIOS).toHaveBeenCalled());
  await tree.unmount();
  resume(true);
  await restoring;
  expect(store.getPendingTransactionsIOS).toHaveBeenCalledTimes(1);
  expect(store.getAvailablePurchases).not.toHaveBeenCalled();
  expect(api.verify).not.toHaveBeenCalled();
});

test('the ad-free owner pays only the upgrade price and keeps a single supporter card', async () => {
  const upgrade = {
    ...product,
    name: '태호군 서포터 팩 업그레이드',
    storeSku: 'supporter_pack_upgrade',
    productCode: 'SUPPORTER_PACK_UPGRADE',
    itemIds: [91, 92, 93],
  };
  api.me.mockResolvedValue({
    accountUuid,
    products: [upgrade],
    isAdFree: true,
    ownedProductCodes: ['AD_REMOVAL'],
  });
  store.fetchProducts.mockResolvedValue([
    {
      type: 'in-app',
      id: upgrade.storeSku,
      displayPrice: '₩6,000',
      currency: 'KRW',
    } as iap.Product,
  ]);
  const view = await mountStore();
  const button = await view.findByLabelText('태호군 서포터 팩 구매 ₩6,000');
  expect(view.getByText('광고 제거 보유 중 · 황금 새싹 의상 3종 추가')).toBeTruthy();
  fireEvent.press(button);
  fireEvent.press(await view.findByText('₩6,000에 구매하기'));
  await waitFor(() =>
    expect(store.requestPurchase).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          apple: { sku: upgrade.storeSku, appAccountToken: accountUuid },
        }),
      }),
    ),
  );
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: true,
    ownedProductCodes: ['AD_REMOVAL', upgrade.productCode],
  });
  await act(async () =>
    store.purchaseUpdatedListener.mock.calls[0]![0]({ ...purchase, productId: upgrade.storeSku }),
  );
  await view.findByText('보유');
  expect(view.getAllByText('태호군 서포터 팩')).toHaveLength(1);
  expect(view.queryByText('₩6,000')).toBeNull();
});

test('losing upgrade eligibility during checkout never substitutes a full-price purchase', async () => {
  const upgrade = { ...product, productCode: 'SUPPORTER_PACK_UPGRADE' };
  api.me.mockResolvedValueOnce({
    accountUuid,
    products: [upgrade],
    isAdFree: true,
    ownedProductCodes: ['AD_REMOVAL'],
  });
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'sku', displayPrice: '₩6,000', currency: 'KRW' } as iap.Product,
  ]);
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  await billing!.offers();
  api.me.mockResolvedValue({
    accountUuid,
    products: [{ ...product, productCode: 'SUPPORTER_PACK', storeSku: 'full' }],
    isAdFree: false,
    ownedProductCodes: [],
  });
  await act(async () => billing!.purchase('sku'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('store initialization failure keeps the server-confirmed banner removal', async () => {
  api.me.mockResolvedValue({
    accountUuid,
    products: [],
    isAdFree: true,
    ownedProductCodes: ['AD_REMOVAL'],
  });
  store.initConnection.mockResolvedValueOnce(false);
  const view = await mountStore();
  await view.findByText('스토어에 연결하지 못했어요.');
  await waitFor(() => expect(useUserStore.getState().currentUser?.isAdFree).toBe(true));
});

test('a pending ad removal also blocks a previously displayed full pack', async () => {
  const pack = { ...product, productCode: 'SUPPORTER_PACK', storeSku: 'pack' };
  const removal = { ...product, productCode: 'AD_REMOVAL', itemIds: [] };
  api.me.mockResolvedValue({
    accountUuid,
    products: [pack, removal],
    isAdFree: false,
    ownedProductCodes: [],
  });
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'pack', displayPrice: '₩9,900', currency: 'KRW' } as iap.Product,
    { type: 'in-app', id: 'sku', displayPrice: '₩3,900', currency: 'KRW' } as iap.Product,
  ]);
  await mount();
  await waitFor(() => expect(billing?.isSyncing).toBe(false));
  await billing!.offers();
  await act(async () =>
    store.purchaseUpdatedListener.mock.calls[0]![0]({ ...purchase, purchaseState: 'pending' }),
  );
  expect(billing!.products).toEqual([removal]);
  await act(async () => billing!.purchase('pack'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('the price on the confirmation sheet must still match the store before payment', async () => {
  const product30 = { ...product, productCode: 'STAR_30', itemIds: [], paidCurrencyAmount: 30 };
  api.me.mockResolvedValue({
    accountUuid,
    products: [product30],
    isAdFree: false,
    ownedProductCodes: [],
  });
  const listing = {
    type: 'in-app',
    id: 'sku',
    displayPrice: '₩3,000',
    currency: 'KRW',
  } as iap.Product;
  store.fetchProducts.mockResolvedValue([listing]);
  const view = await mountStore();
  fireEvent.press(await view.findByLabelText('빕 30개 구매 ₩3,000'));
  store.fetchProducts.mockResolvedValue([{ ...listing, displayPrice: '₩4,000' }]);
  fireEvent.press(view.getByText('₩3,000에 구매하기'));
  await view.findByLabelText('빕 30개 구매 ₩4,000');
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

test('an unavailable store price only disables the affected charge tier', async () => {
  const products = [30, 120, 270, 810].map((amount) => ({
    ...product,
    storeSku: 'star_' + amount,
    productCode: 'STAR_' + amount,
    itemIds: [],
    paidCurrencyAmount: amount,
  }));
  api.me.mockResolvedValue({ accountUuid, products, isAdFree: false, ownedProductCodes: [] });
  store.fetchProducts.mockResolvedValue([
    { type: 'in-app', id: 'star_30', displayPrice: '₩3,000', currency: 'KRW' } as iap.Product,
  ]);
  const view = await mountStore();
  await view.findByText('상품 가격을 불러오지 못했어요.');
  expect(view.getByLabelText('빕 30개 구매 ₩3,000')).toBeEnabled();
  expect(view.getByLabelText('빕 120개')).toBeDisabled();
  fireEvent.press(view.getByLabelText('빕 30개 구매 ₩3,000'));
  expect(view.getByText('보유 100개 → 충전 후 130개')).toBeTruthy();
  fireEvent.press(view.getByText('취소'));
  expect(store.requestPurchase).not.toHaveBeenCalled();
});
