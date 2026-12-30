import { randomUUID } from 'expo-crypto';
import * as Device from 'expo-device';
import {
  canMakePaymentsIOS,
  endConnection,
  ErrorCode,
  fetchProducts,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'expo-iap';
import { Platform } from 'react-native';

// Only the Local scheme's StoreKit fixture uses this ID.
const LOCAL_SKU = 'com.runtaeho.runtaeho.dev.local.storekit';

type Status =
  | 'connecting'
  | 'unavailable'
  | 'missing'
  | 'requesting'
  | 'pending'
  | 'cancelled'
  | 'received'
  | 'failed';

export type StoreCheck =
  | { status: Status }
  | { status: 'ready'; displayPrice: string; currency: string; purchase?: () => void };

function purchaseStatus(purchase: Purchase, accountToken: string): Status {
  if (purchase.purchaseState === 'pending') return 'pending';
  if (purchase.purchaseState !== 'purchased' || !purchase.purchaseToken) return 'failed';
  if (!('environmentIOS' in purchase) || purchase.environmentIOS !== 'Xcode') return 'failed';
  return purchase.appAccountToken?.toLowerCase() === accountToken ? 'received' : 'failed';
}

function errorStatus(error: unknown): Status {
  if (!error || typeof error !== 'object' || !('code' in error)) return 'failed';
  switch (error.code) {
    case ErrorCode.UserCancelled:
      return 'cancelled';
    case ErrorCode.DeferredPayment:
    case ErrorCode.Pending:
      return 'pending';
    default:
      return 'failed';
  }
}

export function startStoreCheck(report: (result: StoreCheck) => void): () => void {
  let closed = false;
  let connected = false;
  let status: StoreCheck['status'] = 'connecting';
  const subscriptions: { remove(): void }[] = [];

  function publish(result: StoreCheck) {
    if (closed) return;
    status = result.status;
    report(result);
  }

  function purchase() {
    if (closed || status !== 'ready') return;
    publish({ status: 'requesting' });
    const token = randomUUID().toLowerCase();
    const waiting = () => status === 'requesting' || status === 'pending';
    subscriptions.push(
      purchaseUpdatedListener((event) => {
        if (waiting() && event.productId === LOCAL_SKU) {
          publish({ status: purchaseStatus(event, token) });
        }
      }),
    );
    subscriptions.push(
      purchaseErrorListener((error) => {
        if (waiting() && (!error.productId || error.productId === LOCAL_SKU)) {
          publish({ status: errorStatus(error) });
        }
      }),
    );

    // The native request can resolve before the store has a result.
    void requestPurchase({
      type: 'in-app',
      request: {
        apple: { sku: LOCAL_SKU, appAccountToken: token },
        google: { skus: [LOCAL_SKU], obfuscatedAccountId: token },
      },
    }).catch((error: unknown) => {
      if (status === 'requesting') publish({ status: errorStatus(error) });
    });
  }

  async function connect() {
    connected = await initConnection();
    if (closed) return disconnect();
    if (!connected) return publish({ status: 'unavailable' });

    const products = await fetchProducts({ skus: [LOCAL_SKU], type: 'in-app' });
    if (closed) return;
    const product = products?.find((item) => item.id === LOCAL_SKU && item.type === 'in-app');
    if (!product) return publish({ status: 'missing' });

    const { displayPrice, currency } = product;
    const local =
      Platform.OS === 'ios' && Device.isDevice === false && (await canMakePaymentsIOS());
    publish({ status: 'ready', displayPrice, currency, ...(local && { purchase }) });
  }

  function disconnect() {
    if (connected) void endConnection().catch(() => {});
  }

  publish({ status });
  void connect().catch(() => publish({ status: 'unavailable' }));
  return () => {
    if (closed) return;
    closed = true;
    subscriptions.forEach((subscription) => subscription.remove());
    disconnect();
  };
}
