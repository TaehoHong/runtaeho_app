import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { cardSurface, GREY, UI } from '~/shared/styles';
import type { StoreOffers } from '../queries/useStoreOffers';

const bib = require('#/assets/images/billing/bib.png');
const artwork: Record<number, number> = {
  30: bib,
  120: require('#/assets/images/billing/bib-stack.png'),
  270: require('#/assets/images/billing/bib-bundle.png'),
  810: require('#/assets/images/billing/bib-box.png'),
};

export function BibIcon({ size = 24 }: { size?: number }) {
  return <Image accessible={false} source={bib} style={{ width: size, height: size }} />;
}

export function BibChargeOptions({
  charges,
  list = false,
}: {
  charges: StoreOffers['charges'];
  list?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const rows = list || width / fontScale < 365;
  return (
    <View style={rows ? s.list : s.grid}>
      {charges.map((item) => (
        <Pressable
          key={item.productCode}
          accessibilityRole="button"
          accessibilityLabel={item.accessibilityLabel}
          disabled={item.disabled}
          onPress={item.onPress}
          style={rows ? s.row : s.card}
        >
          <Image source={artwork[item.amount] ?? bib} style={s.icon} accessible={false} />
          <Text style={s.name}>{item.name}</Text>
          <View style={rows ? s.priceBox : undefined}>
            {item.price && <Text style={s.price}>{item.price}</Text>}
            {!!item.status && <Text style={s.status}>{item.status}</Text>}
            {!item.price && !item.status && <Text>—</Text>}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export function BibBalance({ balance }: { balance: number | undefined }) {
  const t = useAppTranslation();
  return (
    <View style={s.balance}>
      <BibIcon />
      <Text style={s.balanceText}>
        {t('보유 빕 {{amount}}개', { amount: balance?.toLocaleString() ?? '—' })}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', gap: UI.space },
  list: { ...cardSurface, paddingHorizontal: UI.space },
  card: {
    ...cardSurface,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
    paddingVertical: UI.space,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    minHeight: 68,
    gap: UI.space,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[100],
  },
  icon: { width: 60, height: 60 },
  name: { fontWeight: '700', fontSize: UI.body, color: GREY[900] },
  priceBox: {
    marginLeft: 'auto',
    backgroundColor: GREY[50],
    padding: UI.space,
    borderRadius: UI.radius,
  },
  price: { fontSize: 13, fontWeight: '600', color: GREY[700], textAlign: 'center' },
  status: { fontSize: UI.label, textAlign: 'center', color: GREY[700] },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  balanceText: { fontSize: UI.label, fontWeight: '600', color: GREY[900] },
});
