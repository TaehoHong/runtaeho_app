import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { BottomSheetPanel } from '~/shared/components/ui/BottomSheetPanel';
import { dialogTitleStyle, GREY, UI } from '~/shared/styles';
import { SUPPORTER_UPGRADE } from '../models/supporterProducts';
import { NIGHT_PRODUCT, type StoreOffers } from '../queries/useStoreOffers';
import { BibChargeOptions, BibBalance } from './BibChargeOptions';

export function StoreFeedback({ store }: { store: StoreOffers }) {
  const t = useAppTranslation();
  if (store.loading) return <ActivityIndicator />;
  if (!store.error) return null;
  return (
    <View>
      <Text style={s.note}>{t(store.error)}</Text>
      <ActionButton variant="text" label={t('다시 시도')} onPress={store.retry} />
    </View>
  );
}

export function StoreSheet({
  store,
  onClose,
  balance,
  shortage,
  avatar = false,
}: {
  store: StoreOffers;
  onClose: () => void;
  balance?: number | undefined;
  shortage?: number;
  avatar?: boolean;
}) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const { selection, charges } = store;
  return (
    <View style={s.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('닫기')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <BottomSheetPanel maxHeight="90%" scroll={{ padded: true, bottomInset: bottom }}>
        <View style={s.body}>
          {selection ? (
            <>
              <Text style={dialogTitleStyle}>{t('구매 확인')}</Text>
              <Text style={s.title}>
                {selection.productCode === SUPPORTER_UPGRADE
                  ? t('서포터 팩 업그레이드')
                  : selection.name}
              </Text>
              {selection.productCode === SUPPORTER_UPGRADE && (
                <Text style={s.note}>{t('광고 제거 보유 중 · 황금 새싹 의상 3종 추가')}</Text>
              )}
              {!!selection.amount && balance !== undefined && (
                <Text style={s.note}>
                  {t('보유 {{before}}개 → 충전 후 {{after}}개', {
                    before: balance.toLocaleString(),
                    after: (balance + selection.amount).toLocaleString(),
                  })}
                </Text>
              )}
              {avatar && selection.productCode === NIGHT_PRODUCT && (
                <Text style={s.note}>
                  {t('한강 야경만 결제해요. 선택한 의상은 그대로 남아요.')}
                </Text>
              )}
              <ActionButton
                label={t('{{price}}에 구매하기', { price: selection.price })}
                disabled={selection.disabled}
                onPress={store.confirm}
              />
            </>
          ) : (
            <>
              <Text style={dialogTitleStyle}>
                {shortage
                  ? t('빕 {{amount}}개가 부족해요', { amount: shortage.toLocaleString() })
                  : t('빕 충전')}
              </Text>
              <BibBalance balance={balance} />
              <BibChargeOptions charges={charges} list />
              <StoreFeedback store={store} />
              {store.billing && !store.loading && !charges.length && (
                <Text style={s.note}>{t('판매 중인 상품이 없어요.')}</Text>
              )}
              {!!shortage && <Text style={s.note}>{t('충전 후 구매 확인으로 돌아가요.')}</Text>}
            </>
          )}
          <ActionButton variant="neutral" label={t('취소')} onPress={onClose} />
        </View>
      </BottomSheetPanel>
    </View>
  );
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: UI.backdrop, justifyContent: 'flex-end' },
  body: { gap: UI.gap },
  title: { fontSize: UI.title, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  note: { fontSize: UI.body, textAlign: 'center', color: GREY[700] },
});
