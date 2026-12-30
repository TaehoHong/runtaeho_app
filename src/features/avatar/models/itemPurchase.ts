import type { t as translate } from '~/i18n';
import type { Item, ItemPayment } from './Item';

export function paymentOptions(item: Item): ItemPayment[] {
  const { id: itemId, purchaseMethod, point, paidCurrencyPrice } = item;
  const options: ItemPayment[] = [];
  const either = purchaseMethod === 'POINT_OR_PAID_CURRENCY';
  if ((either || purchaseMethod === 'POINT' || purchaseMethod === undefined) && point > 0) {
    options.push({ itemId, paymentMethod: 'POINT', price: point });
  }
  if (
    ((either && point > 0) || purchaseMethod === 'PAID_CURRENCY') &&
    paidCurrencyPrice &&
    paidCurrencyPrice > 0
  ) {
    options.push({ itemId, paymentMethod: 'PAID_CURRENCY', price: paidCurrencyPrice });
  }
  if (
    purchaseMethod == null &&
    point === 0 &&
    (item.isFree || (purchaseMethod === undefined && item.isFree === undefined))
  ) {
    options.push({ itemId, paymentMethod: null, price: 0 });
  }
  return options;
}

export function paymentLabel({ paymentMethod, price }: ItemPayment, t: typeof translate) {
  if (paymentMethod === 'POINT') return `${price.toLocaleString()} P`;
  if (paymentMethod === 'PAID_CURRENCY')
    return t('유료 재화 {{amount}}', { amount: price.toLocaleString() });
  return t('무료');
}

export function itemCheckout(items: readonly Item[], paidItemIds: ReadonlySet<number>) {
  const payments: ItemPayment[] = [];
  let points = 0;
  let paidCurrency = 0;
  let hasChoice = false;
  for (const item of items) {
    const options = paymentOptions(item);
    if (options.length > 1) hasChoice = true;
    const payment = options.length > 1 && paidItemIds.has(item.id) ? options[1] : options[0];
    if (!payment) continue;
    payments.push(payment);
    if (payment.paymentMethod === 'PAID_CURRENCY') paidCurrency += payment.price;
    else points += payment.price;
  }
  return { payments, points, paidCurrency, hasChoice, available: payments.length === items.length };
}
