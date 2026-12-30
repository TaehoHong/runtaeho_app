import { Ionicons } from '@expo/vector-icons';
import { skipToken, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { usePurchaseItems } from '~/features/avatar/queries/avatarQueries';
import { paymentLabel, paymentOptions } from '~/features/avatar/models/itemPurchase';
import { ItemTypeId, type ItemPayment } from '~/features/avatar/models/Item';
import { usePaidCurrencyBalance } from '~/features/wallet/queries/paidCurrencyQueries';
import { useRunningBackgrounds } from '~/features/avatar/hooks/useRunningBackgrounds';
import {
  BACKGROUND_HEIGHT,
  BACKGROUND_WIDTH,
  runningBackgrounds,
} from '~/features/character/skia/runningBackgrounds';
import { useAppTranslation } from '~/i18n';
import { TopScreenSafeAreaView } from '~/shared/components/common/TopScreenSafeAreaView';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { cardStyle, GREY, headerTitleStyle, UI } from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { useAppStore } from '~/stores/app/appStore';
import { useBillingConnection } from '../BillingContext';
import {
  AD_REMOVAL,
  SUPPORTER_PACK,
  SUPPORTER_UPGRADE,
  hasAdRemoval,
} from '../models/supporterProducts';
import type { BillingSession, PurchaseState } from '../services/purchaseSession';

const statusLabel: Record<PurchaseState, string> = {
  requesting: '구매 요청 중',
  pending: '결제 대기 중',
  verifying: '구매 확인 중',
  retry: '구매 내역을 복원해 다시 확인해 주세요.',
  cancelled: '구매 취소',
  failed: '구매하지 못했어요.',
};

function canPurchase(state?: PurchaseState) {
  return !state || state === 'cancelled' || state === 'failed';
}

function StoreProducts({ billing }: { billing: BillingSession | null }) {
  const t = useAppTranslation();
  const {
    selected,
    select,
    backgrounds,
    owned: ownedBackgrounds,
    isPending,
    isError,
    retry,
  } = useRunningBackgrounds();
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const captureLifetime = useScreenLifetime();
  const [notice, setNotice] = useState('');
  const points = useUserStore((state) => state.totalPoint);
  const wallet = usePaidCurrencyBalance(session);
  const checkout = usePurchaseItems();
  const itemOffers = backgrounds.filter(
    ({ isOwned, item }) =>
      !isOwned && paymentOptions(item).some((option) => option.paymentMethod !== null),
  );
  const {
    products = [],
    ownedProductCodes = [],
    purchaseStates = new Map<string, PurchaseState>(),
    isSyncing = false,
  } = billing ?? {};
  const owned = new Set(ownedProductCodes);
  const adFree = hasAdRemoval(ownedProductCodes);
  const hasOutfit = owned.has(SUPPORTER_PACK) || owned.has(SUPPORTER_UPGRADE);
  const busy =
    checkout.isPending ||
    isSyncing ||
    [...purchaseStates.values()].some((state) => state === 'requesting' || state === 'verifying');
  const available = products.filter(({ productCode, itemIds }) => {
    if (owned.has(productCode)) return false;
    if (itemIds.length !== 1) return true;
    if (isPending || isError) return false;
    return !ownedBackgrounds.some(({ itemId }) => itemId === itemIds[0]);
  });
  const purchasable = available.filter(({ storeSku }) => canPurchase(purchaseStates.get(storeSku)));
  const prices = useQuery({
    queryKey: ['billing', 'offers', session, purchasable],
    queryFn: billing?.offers ?? skipToken,
    enabled: !busy && purchasable.length > 0,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const offers = new Map(prices.data?.map((offer) => [offer.storeSku, offer]));
  const missingPrice = purchasable.some(({ storeSku }) => !offers.has(storeSku));

  function confirmItem(title: string, payment: ItemPayment, price: string) {
    if (!session || busy) return;
    const current = captureLifetime();
    Alert.alert(t('구매 확인'), t('{{name}} 구매 {{price}}', { name: title, price }), [
      { text: t('취소'), style: 'cancel' },
      {
        text: t('구매'),
        onPress: () => {
          if (!current() || session !== useAppStore.getState().authenticatedNavigationSession)
            return;
          setNotice('');
          checkout.mutate(
            {
              itemIds: [payment.itemId],
              items: [payment],
              itemTypeId: ItemTypeId.BACKGROUND,
              sessionSnapshot: session,
            },
            {
              onError: () => {
                if (current()) setNotice('구매하지 못했어요.');
              },
            },
          );
        },
      },
    ]);
  }

  async function restore() {
    if (!billing) return;
    const current = captureLifetime();
    setNotice('');
    try {
      await billing.restore();
      if (current()) setNotice('구매 내역을 확인했어요.');
    } catch {
      if (current()) setNotice('구매 내역을 확인하지 못했어요.');
    }
  }

  return (
    <>
      {wallet.isSuccess && (
        <Text style={styles.title}>
          {t('유료 재화 {{amount}}', { amount: wallet.data.toLocaleString() })}
        </Text>
      )}
      {wallet.isError && (
        <ActionButton
          label={t('유료 재화 잔액 다시 조회')}
          variant="neutral"
          onPress={() => void wallet.refetch()}
        />
      )}
      {selected && (
        <ActionButton
          label={t('기본 한강으로 변경')}
          variant="neutral"
          onPress={() => select(null)}
        />
      )}
      {(adFree || hasOutfit) && (
        <View style={styles.card}>
          <Text style={styles.title}>
            {t(hasOutfit ? (adFree ? '태호군 서포터 팩' : '황금 새싹 의상 3종') : '광고 제거')}
          </Text>
          <Text style={styles.body}>{t('보유')}</Text>
        </View>
      )}
      {isError && (
        <>
          <Text style={styles.body}>{t('수집 현황을 불러오지 못했어요.')}</Text>
          <ActionButton variant="neutral" label={t('다시 시도')} onPress={() => void retry()} />
        </>
      )}
      {ownedBackgrounds.map(({ itemId, name, index }) => (
        <View key={itemId} style={styles.card}>
          <ProductTitle index={index} name={t(name)} />
          {selected?.itemId === itemId ? (
            <Text style={styles.body}>{t('사용 중')}</Text>
          ) : (
            <ActionButton
              label={t('러닝 배경으로 사용')}
              variant="neutral"
              accessibilityLabel={t('{{name}} 배경 사용', { name: t(name) })}
              onPress={() => select(itemId)}
            />
          )}
        </View>
      ))}
      {itemOffers.map(({ item, name, index }) => (
        <View key={item.id} style={styles.card}>
          <ProductTitle index={index} name={t(name)} />
          {paymentOptions(item).map((option) => {
            const paid = option.paymentMethod === 'PAID_CURRENCY';
            const price = paymentLabel(option, t);
            return (
              <ActionButton
                key={option.paymentMethod}
                label={price}
                variant={
                  paid && item.purchaseMethod === 'POINT_OR_PAID_CURRENCY' ? 'neutral' : 'primary'
                }
                accessibilityLabel={t('{{name}} 구매 {{price}}', { name: t(name), price })}
                disabled={
                  busy ||
                  (paid ? !wallet.isSuccess || wallet.data < option.price : points < option.price)
                }
                onPress={() => confirmItem(t(name), option, price)}
              />
            );
          })}
        </View>
      ))}
      {billing &&
        !itemOffers.length &&
        !products.length &&
        !owned.size &&
        !ownedBackgrounds.length &&
        !busy &&
        !isError &&
        !isPending && <Text style={styles.body}>{t('판매 중인 상품이 없어요.')}</Text>}
      {available.map(({ storeSku, name, productCode, itemIds, paidCurrencyAmount }) => {
        const background = backgrounds.find(({ itemId }) => itemIds.includes(itemId));
        const state = purchaseStates.get(storeSku);
        const offer = offers.get(storeSku);
        const upgrade = productCode === SUPPORTER_UPGRADE;
        const title = upgrade ? t('태호군 서포터 팩') : offer?.name || t(name);
        return (
          <View key={storeSku} style={styles.card}>
            <ProductTitle index={background?.index ?? -1} name={title} />
            {paidCurrencyAmount != null && (
              <Text style={styles.body}>
                {t('유료 재화 {{amount}} 충전', { amount: paidCurrencyAmount.toLocaleString() })}
              </Text>
            )}
            {productCode === AD_REMOVAL && (
              <Text style={styles.body}>{t('배너 광고 영구 제거')}</Text>
            )}
            {upgrade || productCode === SUPPORTER_PACK ? (
              <Text style={styles.body}>
                {t(
                  upgrade
                    ? '광고 제거 보유 중 · 황금 새싹 의상 3종 추가'
                    : '황금 새싹 의상 3종 + 배너 광고 영구 제거',
                )}
              </Text>
            ) : (
              itemIds.length > 0 &&
              !(background && itemIds.length === 1) && (
                <Text style={styles.body}>
                  {t('아이템 {{count}}개', { count: itemIds.length })}
                </Text>
              )
            )}
            {state && (
              <Text style={styles.body} accessibilityLiveRegion="polite">
                {t(statusLabel[state])}
              </Text>
            )}
            {offer && canPurchase(state) && (
              <ActionButton
                label={offer.displayPrice}
                accessibilityLabel={t('{{name}} 구매 {{price}}', {
                  name: title,
                  price: offer.displayPrice,
                })}
                disabled={busy || prices.isFetching || prices.isError || prices.isPaused}
                onPress={() => {
                  setNotice('');
                  // 네이티브 취소와 결제 대기는 세션의 SKU별 상태로 표시한다.
                  void billing?.purchase(storeSku).catch(() => undefined);
                }}
              />
            )}
          </View>
        );
      })}
      {prices.isPaused ? (
        <Text style={styles.body}>{t('네트워크 연결을 확인해주세요.')}</Text>
      ) : prices.isFetching || isSyncing || isPending ? (
        <ActivityIndicator />
      ) : (prices.isError || missingPrice) && !busy ? (
        <>
          <Text style={styles.body}>{t('상품 가격을 불러오지 못했어요.')}</Text>
          <ActionButton
            label={t('다시 시도')}
            variant="neutral"
            onPress={() => void prices.refetch()}
          />
        </>
      ) : null}
      {billing && (
        <ActionButton
          variant="text"
          label={t('구매 내역 복원')}
          disabled={busy}
          onPress={restore}
        />
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t(notice)}
        </Text>
      )}
    </>
  );
}

function ProductTitle({ index, name }: { index: number; name: string }) {
  return (
    <View style={styles.row}>
      {index >= 0 && (
        <View style={styles.preview}>
          <Image
            accessible={false}
            source={require('#/assets/character/scene/backgrounds.png')}
            style={{
              width: BACKGROUND_WIDTH * runningBackgrounds.length,
              height: BACKGROUND_HEIGHT,
              left: -index * BACKGROUND_WIDTH,
            }}
          />
        </View>
      )}
      <Text style={styles.title}>{name}</Text>
    </View>
  );
}

export function StoreScreen() {
  const t = useAppTranslation();
  const { billing, connecting, reconnect } = useBillingConnection();
  const generation = useAppStore((state) => state.authenticatedNavigationSession?.generation);
  return (
    <TopScreenSafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
          style={styles.icon}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/running'))}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </Pressable>
        <Text style={headerTitleStyle}>{t('상품')}</Text>
        <View style={styles.icon} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <StoreProducts key={generation} billing={billing} />
        {!billing &&
          (connecting ? (
            <ActivityIndicator />
          ) : (
            <>
              <Text style={styles.body}>{t('스토어에 연결하지 못했어요.')}</Text>
              <ActionButton label={t('다시 시도')} onPress={reconnect} />
            </>
          ))}
      </ScrollView>
    </TopScreenSafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.padding,
    minHeight: UI.headerHeight,
  },
  icon: { width: 44, minHeight: 44, justifyContent: 'center' },
  content: { padding: UI.margin, gap: UI.gap },
  card: { ...cardStyle, gap: UI.space },
  row: { flexDirection: 'row', gap: UI.gap, alignItems: 'center' },
  preview: {
    width: BACKGROUND_WIDTH,
    height: BACKGROUND_HEIGHT,
    overflow: 'hidden',
    borderRadius: UI.radius,
  },
  title: { fontSize: UI.title, fontWeight: '700', color: GREY[900], flexShrink: 1 },
  body: { fontSize: UI.body, color: GREY[700] },
});
