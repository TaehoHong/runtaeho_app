/**
 * 아이템 그리드
 * SRP: 아이템 리스트 렌더링만 담당
 */

import React from 'react';
import { FlatList, StyleSheet } from 'react-native';
import type { Item } from '../../models/Item';
import { GRID_LAYOUT } from '../../models/avatarConstants';
import { AvatarItemCard } from './ItemCard';

import { UI } from '~/shared/styles';

interface Props {
  items: readonly Item[];
  hairColor: string;
  onSelectItem: (item: Item) => void;
  isItemSelected: (itemId: number) => boolean;
  onScroll?: React.ComponentProps<typeof FlatList<Item>>['onScroll'];
  onEndReached?: () => void;
  columns?: 4 | 5;
  book?: boolean;
  header?: React.ReactElement | null;
  footer?: React.ReactElement | null;
}

export const ItemsGrid: React.FC<Props> = ({
  items,
  hairColor,
  onSelectItem,
  isItemSelected,
  onEndReached,
  onScroll,
  columns = GRID_LAYOUT.NUM_COLUMNS,
  book = false,
  header,
  footer,
}) => {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => `item-${item.id}`}
      key={columns}
      numColumns={columns}
      renderItem={({ item }) => (
        <AvatarItemCard
          item={item}
          columns={columns}
          book={book}
          hairColor={hairColor}
          isSelected={isItemSelected(item.id)}
          onPress={() => onSelectItem(item)}
        />
      )}
      columnWrapperStyle={[styles.row, !book && styles.shopRow]}
      contentContainerStyle={styles.content}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      onEndReached={onEndReached}
      onScroll={onScroll}
      onEndReachedThreshold={0.25}
      showsVerticalScrollIndicator
      style={styles.grid}
    />
  );
};

const styles = StyleSheet.create({
  grid: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingHorizontal: GRID_LAYOUT.HORIZONTAL_PADDING,
    paddingTop: 8,
    paddingBottom: 20,
  },
  row: {
    columnGap: GRID_LAYOUT.ITEM_SPACING,
    marginBottom: UI.gap,
  },
  shopRow: {
    marginBottom: UI.space,
  },
});
