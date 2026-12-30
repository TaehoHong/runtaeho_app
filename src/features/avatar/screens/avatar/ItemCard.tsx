/**
 * 아이템 카드
 * SRP: 개별 아이템 표시만 담당
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import type { Item } from '../../models/Item';
import { GRID_LAYOUT } from '../../models/avatarConstants';
import { paymentLabel, paymentOptions } from '../../models/itemPurchase';
import { ItemStatus } from '../../models/Item';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { BLUE, GREY, PRIMARY, UI } from '~/shared/styles';
import { useAppTranslation } from '~/i18n';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';
import { Icon } from '~/shared/components/ui';
import { gradeColors } from '../../models/catalog';
import { ItemImage } from './ItemImage';
import { SelectionCheck } from './SelectionCheck';

interface Props {
  columns?: 4 | 5;
  book?: boolean;
  item: Item;
  hairColor: string;
  isSelected: boolean;
  onPress: () => void;
}

const totalHorizontalPadding = GRID_LAYOUT.HORIZONTAL_PADDING * 2;

export const AvatarItemCard: React.FC<Props> = ({
  item,
  hairColor,
  columns = GRID_LAYOUT.NUM_COLUMNS,
  book = false,
  isSelected,
  onPress,
}) => {
  const t = useAppTranslation();
  const { width } = useWindowDimensions();
  const cardWidth =
    (width - totalHorizontalPadding - GRID_LAYOUT.ITEM_SPACING * (columns - 1)) / columns;
  const itemImage = resolveAvatarItemImage(item, hairColor);
  const isEquipped = item.status === ItemStatus.EQUIPPED;
  const isOwned = isEquipped || item.isOwned;
  const options = paymentOptions(item);
  const isPaid = !isOwned && options.length === 1 && options[0]?.paymentMethod === 'POINT';
  const grade = item.grade && gradeColors[item.grade];
  const borderColor =
    grade ||
    (book ? GREY[250] : isEquipped ? BLUE.SECONDARY : isSelected ? PRIMARY[500] : GREY[250]);
  const backgroundColor = !isEquipped && isSelected ? PRIMARY[50] : GREY.WHITE;
  const label = isEquipped
    ? t('착용 중')
    : isOwned
      ? t('보유')
      : options.map((option) => paymentLabel(option, t)).join(' / ') ||
        (item.purchaseMethod === 'CASH' ? t('현금 구매') : t('미획득'));

  return (
    <TouchableOpacity
      style={[styles.container, { width: cardWidth }]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${item.displayName ?? item.name}, ${book ? (isOwned ? t('보유') : t('미획득')) : label}`}
      accessibilityState={{ selected: isSelected }}
    >
      <View style={[styles.card, { backgroundColor, aspectRatio: book ? 1 : 60.6 / 54 }]}>
        {!book && isEquipped && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.equippedTint]} />
        )}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.outline,
            { borderColor, borderWidth: grade || (!book && (isEquipped || isSelected)) ? 2 : 1 },
          ]}
        />
        {itemImage && <ItemImage source={itemImage} gray={book && !isOwned} />}
        {isSelected && !isEquipped && <SelectionCheck inset />}
      </View>
      {!book && (
        <View style={styles.caption}>
          {isPaid && <Icon name="point" size={12} />}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.captionText, !isPaid && styles.status]}
          >
            {isPaid ? item.point.toLocaleString() : label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    minWidth: 0,
  },
  outline: {
    borderRadius: UI.radius,
  },
  equippedTint: {
    borderRadius: UI.radius,
    backgroundColor: BLUE.SECONDARY,
    opacity: 0.1,
  },
  card: {
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },

  caption: {
    alignSelf: 'center',
    maxWidth: '100%',
    minHeight: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  captionText: {
    flexShrink: 1,
    fontSize: UI.label,
    lineHeight: 18,
    color: GREY[900],
    ...getNumberFontStyle('500'),
    textAlign: 'center',
  },
  status: { color: GREY[700] },
});
