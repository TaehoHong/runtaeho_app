import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { GREY, PRIMARY, UI } from '~/shared/styles';
import type { AvatarViewModel } from '../../hooks/useAvatarViewModel';
import {
  defaultItemListFilter,
  defaultItemListOrder,
  directionNames,
  gradeColors,
  gradeNames,
  grades,
  sortNames,
} from '../../models/catalog';
import { getHairColorByHex, GRID_LAYOUT } from '../../models/avatarConstants';
import { type useAvatarCatalogProgress, useAvatarItems } from '../../queries/avatarQueries';
import { ItemTypeId, type Item } from '../../models/Item';

import { CategoryTabs } from './CategoryTabs';
import { ItemsGrid } from './ItemsGrid';
import { CatalogSheet, type Sheet } from './CatalogSheet';

export function useCatalogPreferences() {
  const [filters, setFilters] = useState(defaultItemListFilter);
  const [order, setOrder] = useState(defaultItemListOrder);
  return { filters, setFilters, order, setOrder };
}

export function CatalogPanel({
  vm,
  progress,
  book,
  preferences,
  backgroundGrid,
}: {
  backgroundGrid?: React.ReactNode;
  vm: AvatarViewModel;
  progress: ReturnType<typeof useAvatarCatalogProgress>;
  book: boolean;
  preferences?: ReturnType<typeof useCatalogPreferences>;
}) {
  const t = useAppTranslation();
  const language = useAppLanguage();
  const [columns, setColumns] = useState<4 | 5>(GRID_LAYOUT.NUM_COLUMNS);
  const localPreferences = useCatalogPreferences();
  const { filters, setFilters, order, setOrder } = preferences ?? localPreferences;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const categories = vm.categories;
  const category = book
    ? categories.find((entry) => entry.type === filters.itemTypeId)
    : categories[vm.selectedCategoryIndex];
  const itemTypeId = category?.type;
  const showBackgrounds = !book && itemTypeId === ItemTypeId.BACKGROUND;
  const list = useAvatarItems(
    book ? 'catalog' : 'dressing',
    { ...filters, ...order, ...(itemTypeId == null ? {} : { itemTypeId }) },
    book || (itemTypeId !== undefined && !showBackgrounds),
  );
  const { resolveListItem } = vm;
  const visible = useMemo(() => {
    const items = new Map<number, Item>();
    for (const page of list.data?.pages ?? []) {
      for (const raw of page.content) {
        const item = resolveListItem(raw);
        if (!book && item.acquisitionEnded && !item.isOwned) continue;
        if (filters.ownership === 'UNOWNED' && item.isOwned) continue;
        items.set(item.id, item);
      }
    }
    return Array.from(items.values());
  }, [book, filters.ownership, list.data, resolveListItem]);
  const count =
    Number(filters.itemTypeId != null) +
    Number(filters.ownership !== 'ALL') +
    Number(filters.tier != null);
  const { ownedCount = 0, totalCount = 0 } = progress.data ?? {};
  const part = progress.data?.byItemType.find((entry) => entry.itemType.id === itemTypeId);
  const percent = totalCount ? Math.round((100 * ownedCount) / totalCount) : 0;
  const hair = vm.pendingHairColor;
  const hairColor = getHairColorByHex(hair);
  const next = columns === 5 ? 4 : 5;
  const listKey = JSON.stringify([
    language,
    itemTypeId,
    filters.ownership,
    filters.tier,
    order,
    columns,
  ]);
  const scrolledKey = useRef<string | null>(null);
  const pageKey = `${listKey}:${list.data?.pages.length ?? 0}`;
  const loadNext = () => {
    if (!list.hasNextPage || list.isFetching || list.isError) return;
    scrolledKey.current = null;
    void list.fetchNextPage({ cancelRefetch: false });
  };
  const footer = list.isError ? (
    <Pressable accessibilityRole="button" onPress={() => void list.retryItems()} style={s.empty}>
      <Text style={s.secondary}>{t('아이템을 불러오지 못했어요.')}</Text>
      <Text style={s.bold}>{t('다시 시도')}</Text>
    </Pressable>
  ) : list.isPending || list.isFetchingNextPage ? (
    <ActivityIndicator color={UI.accent} />
  ) : list.hasNextPage ? (
    <Pressable
      accessibilityRole="button"
      disabled={list.isFetching}
      onPress={loadNext}
      style={s.control}
    >
      <Text style={s.bold}>{t('더 보기')}</Text>
    </Pressable>
  ) : !visible.length ? (
    <View style={s.empty}>
      <Text style={s.secondary}>{t('아이템이 없어요.')}</Text>
      {count > 0 && (
        <Pressable
          accessibilityRole="button"
          style={s.control}
          onPress={() => setFilters(defaultItemListFilter)}
        >
          <Text style={s.bold}>{t('필터 초기화')}</Text>
        </Pressable>
      )}
    </View>
  ) : null;

  const tabs = !book && (
    <CategoryTabs
      categories={categories}
      selectedIndex={vm.selectedCategoryIndex}
      onSelectCategory={vm.selectCategory}
    />
  );
  if (showBackgrounds)
    return (
      <View style={s.panel} pointerEvents={vm.isLoading ? 'none' : 'auto'}>
        {tabs}
        {backgroundGrid}
      </View>
    );
  return (
    <View style={s.panel} pointerEvents={vm.isLoading ? 'none' : 'auto'}>
      {book && progress.data && (
        <View style={s.progress}>
          <View style={s.summary}>
            <View style={s.totalProgress}>
              <Text style={s.percent}>{percent}%</Text>
              <Text style={s.secondary}>
                {t('{{owned}} / {{total}}개 수집', { owned: ownedCount, total: totalCount })}
              </Text>
            </View>
            {category && (
              <Text style={[s.secondary, s.partProgress]}>
                {t('{{part}} {{owned}} / {{total}}개 수집', {
                  part: category.displayName,
                  owned: part?.ownedCount ?? 0,
                  total: part?.totalCount ?? 0,
                })}
              </Text>
            )}
          </View>
          <View style={s.track}>
            <View
              style={[s.fill, { width: totalCount ? `${(100 * ownedCount) / totalCount}%` : '0%' }]}
            />
          </View>
        </View>
      )}
      {book &&
        !progress.data &&
        (progress.isError ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void progress.refetch()}
            style={s.empty}
          >
            <Text style={s.secondary}>{t('수집 현황을 불러오지 못했어요.')}</Text>
            <Text style={s.bold}>{t('다시 시도')}</Text>
          </Pressable>
        ) : (
          <View style={s.progress}>
            <ActivityIndicator color={UI.accent} />
          </View>
        ))}
      {tabs}
      <View style={s.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('필터')}
          onPress={() => setSheet('filter')}
          style={[s.control, s.pill, count > 0 && s.active]}
        >
          <Ionicons name="options-outline" size={18} color={GREY[900]} />
          <Text style={s.text}>
            {t('필터')}
            {count ? ' ' + count : ''}
          </Text>
        </Pressable>
        {!book && vm.isHairCategory && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('헤어 색상')}
            accessibilityValue={{ text: hairColor?.name }}
            style={[s.control, s.pill]}
            onPress={() => setSheet('hair')}
          >
            <View style={[s.dot, { backgroundColor: hairColor?.displayHex ?? hair }]} />
            <Text numberOfLines={1} style={s.text}>
              {hairColor?.name}
            </Text>
            <Ionicons name="chevron-down" size={14} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('정렬')}
          accessibilityValue={{
            text: `${t(sortNames[order.sort])} ${t(directionNames[order.direction])}`,
          }}
          style={[s.control, s.sort]}
          onPress={() => setSheet('sort')}
        >
          <Text numberOfLines={1} style={s.text}>
            {t(sortNames[order.sort])}
          </Text>
          <Ionicons name={order.direction === 'ASC' ? 'arrow-up' : 'arrow-down'} size={14} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('{{count}}열로 보기', { count: next })}
          style={[s.control, s.layout]}
          onPress={() => setColumns(next)}
        >
          <Ionicons
            name={columns === 5 ? 'grid-outline' : 'apps-outline'}
            size={21}
            color={GREY[900]}
          />
        </Pressable>
      </View>
      <ItemsGrid
        key={listKey}
        columns={columns}
        book={book}
        items={visible}
        hairColor={hair}
        isItemSelected={(id) => !book && vm.isItemSelected(id)}
        onSelectItem={(item) =>
          book
            ? setSheet({ name: item.displayName ?? item.name, parts: [item] })
            : vm.selectItem(item)
        }
        onScroll={({ nativeEvent }) => {
          const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
          if (contentOffset.y <= 0) return;
          scrolledKey.current = pageKey;
          if (contentSize && layoutMeasurement) {
            const remaining = contentSize.height - layoutMeasurement.height - contentOffset.y;
            if (remaining <= layoutMeasurement.height * 0.25) loadNext();
          }
        }}
        onEndReached={() => {
          if (scrolledKey.current === pageKey) loadNext();
        }}
        header={
          book ? (
            <View style={s.legend}>
              {grades.map((g) => (
                <View key={g} style={s.legendItem}>
                  <View style={[s.dot, { backgroundColor: gradeColors[g] }]} />
                  <Text style={s.legendText}>{t(gradeNames[g])}</Text>
                </View>
              ))}
            </View>
          ) : null
        }
        footer={footer}
      />
      {sheet && (
        <CatalogSheet
          book={book}
          sheet={sheet}
          close={() => setSheet(null)}
          hair={hair}
          filters={filters}
          apply={setFilters}
          order={order}
          onSort={setOrder}
          onHair={vm.selectHairColor}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  panel: { flex: 1, minHeight: 0, backgroundColor: GREY[50] },
  progress: { paddingHorizontal: UI.margin, paddingVertical: 16, gap: 12 },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 10,
    rowGap: 4,
  },
  totalProgress: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  partProgress: { marginLeft: 'auto' },
  percent: { fontSize: 26, fontWeight: '700', color: GREY[900] },
  track: { height: 6, borderRadius: 3, backgroundColor: GREY[200], overflow: 'hidden' },
  fill: { height: 6, backgroundColor: PRIMARY[700] },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 10,
    gap: UI.space,
    paddingTop: 8,
  },
  control: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  pill: {
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[200],
    paddingHorizontal: 10,
    backgroundColor: GREY.WHITE,
    flexShrink: 1,
  },
  active: { borderColor: PRIMARY[900], backgroundColor: PRIMARY[50] },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GREY[300],
  },
  sort: { marginLeft: 'auto', flexShrink: 1, paddingLeft: 4 },
  layout: { width: 44 },
  text: { fontSize: UI.body, fontWeight: '600', color: GREY[900], flexShrink: 1 },
  bold: { fontSize: UI.body, fontWeight: '600', color: GREY[900] },
  secondary: { fontSize: UI.label, color: GREY[700] },
  legendText: { fontSize: UI.label, color: GREY[900] },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  empty: { alignItems: 'center', paddingVertical: 32, gap: 12 },
});
