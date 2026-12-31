import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { TouchableCard } from '~/shared/components/ui/Card';
import { GREY, UI } from '~/shared/styles';
import type { StoreOffers } from '../queries/useStoreOffers';

const pieces = [
  require('#/assets/items/Sprout/golden-top.png'),
  require('#/assets/items/Sprout/golden-bottom.png'),
  require('#/assets/items/Sprout/golden-shoes.png'),
];

function AdIcon() {
  return (
    <View style={s.adIcon}>
      <Text style={s.adText}>AD</Text>
      <View style={s.strike} />
    </View>
  );
}

export function SupporterOffers({ store }: { store: StoreOffers }) {
  const t = useAppTranslation();
  const { adFree, hasOutfit, pack, ad } = store;
  const upgrade = adFree && !hasOutfit;
  const outfitOnly = hasOutfit && !adFree;
  return (
    <>
      {(pack || hasOutfit) && (
        <View style={s.pack}>
          <View style={s.art}>
            <Image
              source={require('#/assets/images/billing/supporter.png')}
              style={s.image}
              resizeMode="stretch"
              accessible={false}
            />
            <Text style={s.heading}>
              {t(
                upgrade
                  ? '서포터 팩 업그레이드'
                  : outfitOnly
                    ? '황금 새싹 의상 3종'
                    : '태호군 서포터 팩',
              )}
            </Text>
            {!outfitOnly && (
              <Text style={s.description}>
                {upgrade
                  ? t('광고 제거 보유 중 · 황금 새싹 의상 3종 추가')
                  : t('황금 새싹 의상 3종 + 배너 광고 영구 제거').replace(' + ', '\n+ ')}
              </Text>
            )}
            <View style={s.pieces}>
              {pieces.map((source, i) => (
                <View style={s.tile} key={i}>
                  <Image source={source} style={s.piece} />
                </View>
              ))}
              {!upgrade && !outfitOnly && (
                <View style={s.tile}>
                  <AdIcon />
                </View>
              )}
            </View>
          </View>
          <View style={s.cta}>
            {pack?.status && <Text style={s.note}>{pack.status}</Text>}
            {pack ? (
              <ActionButton
                variant="dark"
                accessibilityLabel={pack.accessibilityLabel}
                disabled={pack.disabled}
                label={
                  pack.price
                    ? t(upgrade ? '{{price}}에 업그레이드' : '{{price}}에 구매하기', {
                        price: pack.price,
                      })
                    : '—'
                }
                onPress={pack.onPress}
              />
            ) : (
              <Text style={s.owned}>{t('보유')}</Text>
            )}
          </View>
        </View>
      )}
      {(ad || adFree) && (
        <TouchableCard
          style={s.adRow}
          accessibilityRole="button"
          disabled={!ad || ad.disabled}
          onPress={ad?.onPress}
          accessibilityLabel={ad?.accessibilityLabel}
        >
          <AdIcon />
          <View style={s.details}>
            <Text style={s.name}>{t('광고 제거')}</Text>
            <Text style={s.note}>{t('배너 광고 영구 제거')}</Text>
          </View>
          {ad?.status && <Text style={s.note}>{ad.status}</Text>}
          <Text style={s.name}>{adFree ? t('보유 중') : (ad?.price ?? '—')}</Text>
          {ad && <Ionicons name="chevron-forward" size={16} color={GREY[900]} />}
        </TouchableCard>
      )}
    </>
  );
}
const s = StyleSheet.create({
  pack: { backgroundColor: '#FFE99E', borderRadius: UI.radius, overflow: 'hidden' },
  image: { position: 'absolute', right: 0, top: 0, width: '100%', height: 155 },
  art: {
    minHeight: 155,
    paddingHorizontal: UI.padding,
    paddingTop: 20,
    paddingBottom: 14,
    justifyContent: 'space-between',
    gap: 6,
  },
  heading: { color: '#32210F', fontSize: 19, fontWeight: '700', width: '64%' },
  description: { width: '58%', fontSize: UI.label, lineHeight: 18, color: '#5A3B1A' },
  pieces: { flexDirection: 'row', gap: 4, flexWrap: 'wrap', width: '64%' },
  tile: {
    borderRadius: UI.radius,
    backgroundColor: '#FFFCED',
    borderWidth: 1,
    borderColor: '#F6CE68',
    width: '22%',
    maxWidth: 41,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  piece: { width: '96%', height: '96%', resizeMode: 'contain' },
  cta: { paddingHorizontal: UI.padding, paddingBottom: 14 },
  owned: { textAlign: 'center', color: GREY[900], padding: UI.padding, fontWeight: '700' },
  adRow: { flexDirection: 'row', gap: UI.space, alignItems: 'center', flexWrap: 'wrap' },
  adIcon: {
    width: 22,
    height: 18,
    borderWidth: 1.5,
    borderColor: GREY[800],
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  adText: { fontSize: 9, color: GREY[800], fontWeight: '700' },
  strike: {
    width: 30,
    height: 3,
    backgroundColor: GREY[800],
    position: 'absolute',
    transform: [{ rotate: '-48deg' }],
    borderWidth: 0.5,
    borderColor: GREY.WHITE,
  },
  details: { flexGrow: 1, gap: 3, marginLeft: 6 },
  name: { fontSize: UI.body, fontWeight: '700', color: GREY[900] },
  note: { fontSize: UI.label, color: GREY[700] },
});
