import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ImageBackground, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRunningBackgrounds } from '~/features/avatar/hooks/useRunningBackgrounds';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { usePaidCurrencyBalance } from '~/features/wallet/queries/paidCurrencyQueries';
import { useAppTranslation } from '~/i18n';
import { TopScreenSafeAreaView } from '~/shared/components/common/TopScreenSafeAreaView';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { GREY, UI } from '~/shared/styles';
import { useAppStore } from '~/stores/app/appStore';
import { BibBalance, BibChargeOptions } from '../components/BibChargeOptions';
import { StoreFeedback, StoreSheet } from '../components/StoreSheet';
import { SupporterOffers } from '../components/SupporterOffers';
import { useStoreOffers } from '../queries/useStoreOffers';

export function StoreScreen() {
  const generation = useAppStore((state) => state.authenticatedNavigationSession?.generation);
  return <StoreContent key={generation} />;
}

function StoreContent() {
  const t = useAppTranslation();
  const session = useAppStore((state) => state.authenticatedNavigationSession);
  const wallet = usePaidCurrencyBalance(session);
  const catalog = useRunningBackgrounds();
  const night = catalog.night;
  const store = useStoreOffers(true, night?.isOwned ? undefined : night?.itemId);
  const onDismiss = useForceUpdateModalDismissal(!!store.selection, store.dismiss);
  const { billing, busy, charges, night: offer } = store;
  const captureLifetime = useScreenLifetime();
  const [notice, setNotice] = useState('');
  const applied = night?.isOwned && catalog.selected?.itemId === night.itemId;
  async function restore() {
    if (!billing || busy) return;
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
    <TopScreenSafeAreaView style={s.container}>
      <ScreenHeader
        title={t('상점')}
        backLabel={t('뒤로 가기')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
        right={
          <Pressable
            accessibilityRole="button"
            disabled={!billing || busy}
            onPress={restore}
            style={s.restore}
          >
            <Text style={s.caption}>{t('구매 내역 복원')}</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={s.content}>
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.caption}>
            {t(notice)}
          </Text>
        )}
        <SupporterOffers store={store} />
        {charges.length > 0 && (
          <>
            <View style={s.heading}>
              <Text style={s.title}>{t('빕 충전')}</Text>
              <BibBalance balance={wallet.isSuccess ? wallet.data : undefined} />
            </View>
            <BibChargeOptions charges={charges} />
          </>
        )}
        {wallet.isError && (
          <ActionButton
            variant="text"
            label={t('유료 재화 잔액 다시 조회')}
            onPress={() => void wallet.refetch()}
          />
        )}
        {night && (offer || night.isOwned) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              night.isOwned
                ? t(applied ? '기본 한강으로 변경' : '{{name}} 배경 사용', { name: t(night.name) })
                : offer?.accessibilityLabel
            }
            disabled={!night.isOwned && offer?.disabled}
            onPress={
              night.isOwned ? () => catalog.select(applied ? null : night.itemId) : offer?.onPress
            }
          >
            <ImageBackground
              source={require('#/assets/images/billing/han-night.png')}
              style={s.banner}
              resizeMode="stretch"
            >
              <Text style={s.kicker}>{t('러닝 배경')}</Text>
              <Text style={s.night}>{t(night.name)}</Text>
              {offer?.status && <Text style={s.kicker}>{offer.status}</Text>}
              {applied && <Text style={s.kicker}>{t('사용 중')}</Text>}
              <View style={s.chip}>
                <Text style={s.price}>
                  {night.isOwned
                    ? t(applied ? '기본 한강으로 변경' : '러닝 배경으로 사용')
                    : (offer?.price ?? '—')}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={GREY[900]} />
              </View>
            </ImageBackground>
          </Pressable>
        )}
        {catalog.isError && (
          <View>
            <Text>{t('수집 현황을 불러오지 못했어요.')}</Text>
            <ActionButton
              variant="neutral"
              label={t('다시 시도')}
              onPress={() => void catalog.retry()}
            />
          </View>
        )}
        <StoreFeedback store={store} />
        {billing &&
          !busy &&
          !store.loading &&
          !catalog.isPending &&
          !catalog.isError &&
          !store.pack &&
          !store.ad &&
          !charges.length &&
          !offer && <Text style={s.caption}>{t('판매 중인 상품이 없어요.')}</Text>}
      </ScrollView>
      <Modal
        visible={!!store.selection}
        transparent
        animationType="fade"
        onDismiss={onDismiss}
        onRequestClose={store.dismiss}
      >
        {store.selection && (
          <StoreSheet
            store={store}
            onClose={store.dismiss}
            balance={wallet.isSuccess ? wallet.data : undefined}
          />
        )}
      </Modal>
    </TopScreenSafeAreaView>
  );
}
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.background },
  restore: { minHeight: 44, justifyContent: 'center', maxWidth: '38%' },
  caption: { fontSize: UI.label, color: GREY[700] },
  content: { padding: UI.margin, paddingTop: UI.space, gap: UI.gap, paddingBottom: 48 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginTop: 6,
  },
  title: { fontSize: UI.title, fontWeight: '700', color: GREY[900] },
  banner: {
    minHeight: 158,
    marginTop: 6,
    padding: UI.padding,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 6,
    borderRadius: UI.radius,
    overflow: 'hidden',
    backgroundColor: '#22224E',
  },
  kicker: { fontSize: UI.label, color: '#DBDDFB', maxWidth: '58%' },
  night: { fontSize: 20, fontWeight: '700', color: GREY.WHITE },
  chip: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GREY.WHITE,
    borderRadius: UI.radius,
    paddingHorizontal: 14,
    minHeight: 40,
    gap: 4,
    maxWidth: '62%',
  },
  price: { fontSize: UI.body, fontWeight: '700', color: '#22224E', flexShrink: 1 },
});
