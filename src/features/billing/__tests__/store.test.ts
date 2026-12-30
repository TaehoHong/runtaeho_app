import { waitFor } from '@testing-library/react-native';
import * as Device from 'expo-device';
import * as iap from 'expo-iap';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Platform } from 'react-native';
import { startStoreCheck, type StoreCheck } from '../services/store';

jest.mock('expo-crypto', () => ({ randomUUID: () => '4a64d4ea-d136-4230-bccc-6b237fc466de' }));
jest.mock('expo-device', () => ({ __esModule: true, isDevice: false }));
jest.mock('expo-iap', () => ({
  initConnection: jest.fn(),
  endConnection: jest.fn(),
  fetchProducts: jest.fn(),
  requestPurchase: jest.fn(),
  purchaseUpdatedListener: jest.fn(),
  purchaseErrorListener: jest.fn(),
  canMakePaymentsIOS: jest.fn(),
  ErrorCode: {
    UserCancelled: 'user-cancelled',
    Pending: 'pending',
    DeferredPayment: 'deferred-payment',
  },
}));

const store = jest.mocked(iap);
const fixture = readFileSync(join(__dirname, '../../../../ios/Local.storekit'), 'utf8');
const sku: string = JSON.parse(fixture).products[0].productID;
const token = '4a64d4ea-d136-4230-bccc-6b237fc466de';
const product = { id: sku, type: 'in-app', displayPrice: '$0.99', currency: 'USD' };
const report = jest.fn<void, [StoreCheck]>();
const remove = jest.fn();
let close: () => void;

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  store.initConnection.mockResolvedValue(true);
  store.endConnection.mockResolvedValue(true);
  store.canMakePaymentsIOS.mockResolvedValue(true);
  store.fetchProducts.mockResolvedValue([product as iap.Product]);
  store.requestPurchase.mockResolvedValue(null);
  store.purchaseUpdatedListener.mockReturnValue({ remove });
  store.purchaseErrorListener.mockReturnValue({ remove });
});

afterEach(() => {
  close();
  jest.restoreAllMocks();
});

async function connect() {
  close = startStoreCheck(report);
  await waitFor(() =>
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ status: 'ready' })),
  );
  const result = report.mock.calls.at(-1)![0];
  if (result.status !== 'ready') throw new Error(result.status);
  return result;
}

it('uses the localized price and sends one request until the matching store event arrives', async () => {
  const ready = await connect();
  expect(store.fetchProducts).toHaveBeenCalledWith({ skus: [sku], type: 'in-app' });
  expect(ready).toMatchObject({ displayPrice: '$0.99', currency: 'USD' });
  ready.purchase!();
  ready.purchase!();
  await Promise.resolve();
  expect(store.requestPurchase).toHaveBeenCalledTimes(1);
  expect(store.requestPurchase).toHaveBeenCalledWith({
    type: 'in-app',
    request: {
      apple: { sku, appAccountToken: token },
      google: { skus: [sku], obfuscatedAccountId: token },
    },
  });
  const update = store.purchaseUpdatedListener.mock.calls[0]![0];
  const purchase = {
    productId: sku,
    purchaseState: 'purchased',
    environmentIOS: 'Xcode',
    appAccountToken: token.toUpperCase(),
    purchaseToken: 'local-only',
  } as iap.Purchase;
  update({ ...purchase, productId: 'other' });
  expect(report).toHaveBeenLastCalledWith({ status: 'requesting' });
  update({ ...purchase, purchaseState: 'pending' });
  ready.purchase!();
  expect(store.requestPurchase).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenLastCalledWith({ status: 'pending' });
  update(purchase);
  expect(report).toHaveBeenLastCalledWith({ status: 'received' });
});

it.each([
  ['user-cancelled', 'cancelled'],
  ['deferred-payment', 'pending'],
  ['pending', 'pending'],
  ['network-error', 'failed'],
])('handles %s without treating it as a completed payment', async (code, status) => {
  const ready = await connect();
  ready.purchase!();
  store.purchaseErrorListener.mock.calls[0]![0]({ code } as iap.ExpoPurchaseError);
  expect(report).toHaveBeenLastCalledWith({ status });
});

it.each([{ appAccountToken: 'other' }, { environmentIOS: 'Sandbox' }, { purchaseToken: null }])(
  'rejects an unexpected local purchase payload %o',
  async (override) => {
    const ready = await connect();
    ready.purchase!();
    store.purchaseUpdatedListener.mock.calls[0]![0]({
      productId: sku,
      purchaseState: 'purchased',
      environmentIOS: 'Xcode',
      appAccountToken: token,
      purchaseToken: 'local-only',
      ...override,
    } as iap.Purchase);
    expect(report).toHaveBeenLastCalledWith({ status: 'failed' });
  },
);

it.each(['android', 'device', 'restricted'])('only reads the price on %s', async (mode) => {
  if (mode === 'android') jest.replaceProperty(Platform, 'OS', 'android');
  if (mode === 'device') jest.replaceProperty(Device, 'isDevice', true);
  if (mode === 'restricted') store.canMakePaymentsIOS.mockResolvedValue(false);
  expect((await connect()).purchase).toBeUndefined();
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

it.each(['missing', 'disconnected', 'unavailable'])('blocks checkout when %s', async (mode) => {
  if (mode === 'missing') store.fetchProducts.mockResolvedValue([]);
  if (mode === 'disconnected') store.initConnection.mockResolvedValue(false);
  if (mode === 'unavailable') store.initConnection.mockRejectedValue(new Error('Missing module'));
  close = startStoreCheck(report);
  await waitFor(() =>
    expect(report).toHaveBeenLastCalledWith({
      status: mode === 'missing' ? 'missing' : 'unavailable',
    }),
  );
  if (mode !== 'missing') expect(store.fetchProducts).not.toHaveBeenCalled();
  expect(store.requestPurchase).not.toHaveBeenCalled();
});

it('removes listeners and ignores late results after leaving QA', async () => {
  const ready = await connect();
  ready.purchase!();
  close();
  store.purchaseErrorListener.mock.calls[0]![0]({
    code: iap.ErrorCode.UserCancelled,
  } as iap.ExpoPurchaseError);
  expect(report).toHaveBeenLastCalledWith({ status: 'requesting' });
  expect(remove).toHaveBeenCalledTimes(2);
  expect(store.endConnection).toHaveBeenCalledTimes(1);
});

it('closes a connection that finishes opening after leaving QA', async () => {
  close = startStoreCheck(report);
  close();
  await waitFor(() => expect(store.endConnection).toHaveBeenCalledTimes(1));
  expect(store.fetchProducts).not.toHaveBeenCalled();
  expect(report).toHaveBeenCalledTimes(1);
});

it('also handles a rejected request without a native purchase event', async () => {
  store.requestPurchase.mockRejectedValueOnce({ code: iap.ErrorCode.UserCancelled });
  const ready = await connect();
  ready.purchase!();
  await waitFor(() => expect(report).toHaveBeenLastCalledWith({ status: 'cancelled' }));
});
