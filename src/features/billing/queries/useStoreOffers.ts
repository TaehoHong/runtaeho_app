import { skipToken, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAppTranslation } from '~/i18n';
import { useAppStore } from '~/stores/app/appStore';
import { useUserStore } from '~/stores/user/userStore';
import { useBillingConnection } from '../BillingContext';
import { AD_REMOVAL, SUPPORTER_PACK, SUPPORTER_UPGRADE } from '../models/supporterProducts';
import type { PurchaseState, StoreOffer } from '../services/purchaseSession';

const statusLabel: Record<PurchaseState, string> = {
  requesting: '구매 요청 중',
  pending: '결제 대기 중',
  verifying: '구매 확인 중',
  retry: '구매 내역을 복원해 다시 확인해 주세요.',
  cancelled: '구매 취소',
  failed: '구매하지 못했어요.',
};

export const NIGHT_PRODUCT = 'BACKGROUND_HAN_NIGHT';

export function useStoreOffers(enabled: boolean, nightItemId?: number) {
  const t = useAppTranslation();
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const connection = useBillingConnection(enabled);
  const { billing, ownedProductCodes: owned } = connection;
  const [selected, setSelected] = useState<StoreOffer>();
  const adFree = useUserStore((state) => state.currentUser?.isAdFree === true);
  const hasOutfit = owned.includes(SUPPORTER_PACK) || owned.includes(SUPPORTER_UPGRADE);
  const packCode = adFree ? SUPPORTER_UPGRADE : SUPPORTER_PACK;
  const states = billing?.purchaseStates;
  const busy =
    !!billing?.isSyncing ||
    Array.from(states?.values() ?? []).some(
      (value) => value === 'requesting' || value === 'verifying',
    );
  const products = (billing?.products ?? []).filter((product) => {
    if (owned.includes(product.productCode)) return false;
    if (product.productCode === NIGHT_PRODUCT)
      return product.itemIds.length === 1 && product.itemIds[0] === nightItemId;
    if (product.productCode === AD_REMOVAL) return !adFree;
    if (product.productCode === packCode) return !hasOutfit;
    return (product.paidCurrencyAmount ?? 0) > 0;
  });
  const available = products.filter(({ storeSku }) => {
    const state = states?.get(storeSku);
    return !state || state === 'cancelled' || state === 'failed';
  });
  const prices = useQuery({
    queryKey: ['billing', 'offers', session, available],
    queryFn: billing?.offers ?? skipToken,
    enabled: enabled && !busy && available.length > 0,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const offers = new Map(
    prices.isSuccess ? prices.data.map((offer) => [offer.storeSku, offer]) : [],
  );
  const listings = products.map(({ productCode, storeSku, paidCurrencyAmount }) => {
    const offer = offers.get(storeSku);
    const name = paidCurrencyAmount
      ? t('유료 재화 {{amount}}', { amount: paidCurrencyAmount.toLocaleString() })
      : t(
          productCode === NIGHT_PRODUCT
            ? '한강 야경'
            : productCode === AD_REMOVAL
              ? '광고 제거'
              : '태호군 서포터 팩',
        );
    const state = states?.get(storeSku);
    const status = state ? t(statusLabel[state]) : undefined;
    const price = offer?.displayPrice;
    return {
      productCode,
      amount: paidCurrencyAmount ?? 0,
      name,
      price,
      status,
      accessibilityLabel: price
        ? t('{{name}} 구매 {{price}}', { name, price })
        : [name, status].filter(Boolean).join(', '),
      disabled: !offer || busy || prices.isFetching,
      onPress: () => setSelected(offer),
    };
  });
  const selection =
    selected && offers.get(selected.storeSku) === selected
      ? listings.find((item) => item.productCode === selected.productCode)
      : undefined;
  function dismiss() {
    setSelected(undefined);
  }
  function confirm() {
    if (
      !selected ||
      !selection ||
      selection.disabled ||
      !billing ||
      session !== useAppStore.getState().authenticatedNavigationSession
    )
      return;
    dismiss();
    void billing.purchase(selected.storeSku, selected).catch(() => {
      /* purchaseStates에 반영된다. */
    });
  }
  const missing = available.some((item) => !offers.has(item.storeSku));
  const loading = connection.connecting || prices.isFetching;
  const error =
    !billing && !connection.connecting
      ? '스토어에 연결하지 못했어요.'
      : missing && !busy && !loading
        ? '상품 가격을 불러오지 못했어요.'
        : undefined;
  return {
    billing,
    busy,
    adFree,
    hasOutfit,
    loading,
    error,
    retry: billing ? () => void prices.refetch() : connection.reconnect,
    pack: listings.find((item) => item.productCode === packCode),
    ad: listings.find((item) => item.productCode === AD_REMOVAL),
    night: listings.find((item) => item.productCode === NIGHT_PRODUCT),
    charges: listings.filter((item) => item.amount).sort((a, b) => a.amount - b.amount),
    selection,
    confirm,
    dismiss,
  };
}

export type StoreOffers = ReturnType<typeof useStoreOffers>;
