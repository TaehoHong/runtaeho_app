import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BibIcon } from '~/features/billing/components/BibChargeOptions';
import { StoreFeedback } from '~/features/billing/components/StoreSheet';
import type { StoreOffers } from '~/features/billing/queries/useStoreOffers';
import { runningBackgrounds } from '~/features/character/skia/runningBackgrounds';
import { useAppTranslation } from '~/i18n';
import { Icon } from '~/shared/components/ui';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI } from '~/shared/styles';
import type { AvatarViewModel } from '../../hooks/useAvatarViewModel';
import { paymentLabel, paymentOptions } from '../../models/itemPurchase';
import { SelectionCheck } from './SelectionCheck';

export function BackgroundThumbnail({ name }: { name: string }) {
  const index = runningBackgrounds.findIndex((scene) => scene.itemName === name);
  if (index < 0) return null;
  return (
    <View style={s.crop}>
      <Image
        accessible={false}
        source={require('#/assets/character/scene/backgrounds.png')}
        resizeMode="stretch"
        style={{
          width: `${runningBackgrounds.length * 100}%`,
          height: '100%',
          left: `${-index * 100}%`,
        }}
      />
    </View>
  );
}

const order = [
  'han-night',
  'golden-han',
  'spring-bank',
  'morning-track',
  'snow-hills',
  'hero-city',
  'berry-mail',
  'moon-ripples',
];

export function BackgroundGrid({ vm, store }: { vm: AvatarViewModel; store: StoreOffers }) {
  const t = useAppTranslation();
  const { catalog, background } = vm;
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale < 350 ? 2 : 4;
  const sorted = catalog.backgrounds
    .slice()
    .sort((a, b) => order.indexOf(a.itemName) - order.indexOf(b.itemName));
  if (catalog.isPending) return <ActivityIndicator color={UI.accent} />;
  if (catalog.isError)
    return (
      <ActionButton label={t('다시 시도')} onPress={() => void catalog.retry()} variant="neutral" />
    );
  return (
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.heading}>
        <Text style={s.title}>{t(background?.name ?? '기본 한강')}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={!background}
          style={s.reset}
          onPress={() => vm.selectBackground(null)}
        >
          <Text style={s.secondary}>{t(background ? '기본 한강 보기' : '기본 배경')}</Text>
          {background && <Ionicons name="chevron-forward" size={14} color={GREY[700]} />}
        </Pressable>
      </View>
      <View style={s.grid}>
        {sorted.map((bg) => {
          const selected = bg.itemId === background?.itemId;
          const options = paymentOptions(bg.item);
          const offer = bg.itemId === catalog.night?.itemId ? store.night : undefined;
          const label = bg.isOwned
            ? t(catalog.selected?.itemId === bg.itemId ? '사용 중' : '보유')
            : (offer?.status ??
              offer?.price ??
              (options.map((p) => paymentLabel(p, t)).join(' / ') || t('판매 준비 중')));
          return (
            <Pressable
              key={bg.itemId}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={t(bg.name) + ', ' + label}
              style={[s.cell, { width: columns === 4 ? '25%' : '50%' }]}
              onPress={() => vm.selectBackground(bg.itemId)}
            >
              <View style={[s.thumb, selected && s.selected]}>
                <BackgroundThumbnail name={bg.itemName} />
                {selected && <SelectionCheck inset />}
              </View>
              <Text style={s.name}>{t(bg.name)}</Text>
              <View style={s.prices}>
                {bg.isOwned || !options.length ? (
                  <Text style={s.price}>{label}</Text>
                ) : (
                  options.map(({ paymentMethod, price }, i) => (
                    <View key={paymentMethod ?? 'free'} style={s.option}>
                      {i > 0 && <Text style={s.price}>/</Text>}
                      {paymentMethod === 'POINT' ? (
                        <Icon name="point" size={12} />
                      ) : paymentMethod === 'PAID_CURRENCY' ? (
                        <BibIcon size={19} />
                      ) : null}
                      <Text style={s.price}>{price ? price.toLocaleString() : t('무료')}</Text>
                    </View>
                  ))
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      {vm.cashBackground && <StoreFeedback store={store} />}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: UI.margin, paddingBottom: UI.gap },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderColor: GREY[100],
    minHeight: 50,
  },
  title: { fontSize: UI.title, fontWeight: '700', color: GREY[900] },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  secondary: { fontSize: UI.label, color: GREY[700] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: UI.gap },
  cell: { alignItems: 'center', paddingHorizontal: 4, gap: 4 },
  thumb: { width: '100%', aspectRatio: 1.13, borderRadius: UI.radius, overflow: 'hidden' },
  crop: { width: '100%', height: '100%', overflow: 'hidden', borderRadius: UI.radius },
  selected: { borderWidth: 2, borderColor: UI.accent },
  name: { fontSize: 11, fontWeight: '600', color: GREY[900], textAlign: 'center' },
  prices: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    minHeight: 18,
  },
  option: { flexDirection: 'row', alignItems: 'center' },
  price: { fontSize: 11, fontWeight: '600', color: GREY[800], textAlign: 'center' },
});
