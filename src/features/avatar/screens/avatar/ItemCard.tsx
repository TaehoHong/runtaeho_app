/**
 * 아이템 카드
 * SRP: 개별 아이템 표시만 담당
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import type { Item } from '../../models/Item';
import { GRID_LAYOUT } from '../../models/avatarConstants';
import { ItemStatus } from '../../models/Item';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { BLUE, GREY, PRIMARY } from '~/shared/styles';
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
  const isPaid = !isOwned && item.point > 0;
  const grade = item.grade && gradeColors[item.grade];
  const borderColor =
    grade ||
    (book ? GREY[250] : isEquipped ? BLUE.SECONDARY : isSelected ? PRIMARY[500] : GREY[250]);
  const backgroundColor = !isEquipped && isSelected ? PRIMARY[50] : GREY.WHITE;
  const label = isEquipped
    ? t('착용 중')
    : isOwned
      ? t('보유')
      : item.point === 0
        ? t('무료')
        : `${item.point.toLocaleString()} P`;

  return (
    <TouchableOpacity
      style={[styles.container, { width: cardWidth }]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${item.displayName ?? item.name}, ${book ? (isOwned ? t('보유') : t('미획득')) : label}`}
      accessibilityState={{ selected: isSelected }}
    >
      <View style={[styles.card, { backgroundColor }]}>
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
        {isSelected && <SelectionCheck />}
      </View>
      {!book && (
        <View style={styles.caption}>
          {isPaid && <Icon name="point" size={cardWidth < 60 ? 12 : 14} />}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.captionText,
              cardWidth < 60 && styles.small,
              (isPaid || isEquipped) && styles.boldText,
            ]}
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
    borderRadius: 14,
  },
  equippedTint: {
    borderRadius: 14,
    backgroundColor: BLUE.SECONDARY,
    opacity: 0.1,
  },
  card: {
    aspectRatio: 1,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },

  caption: {
    alignSelf: 'center',
    maxWidth: '100%',
    minHeight: 20,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  captionText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: GREY[900],
    ...getNumberFontStyle('600'),
    textAlign: 'center',
  },
  small: { fontSize: 11 },
  boldText: {
    ...getNumberFontStyle('700'),
  },
});
