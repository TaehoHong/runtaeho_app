import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { GREY, PRIMARY } from '~/shared/styles';
import {
  defaultItemListFilter,
  directionNames,
  directionOptions,
  gradeColors,
  gradeNames,
  grades,
  ownershipNames,
  ownershipOptions,
  sortNames,
  sortOptions,
  type ItemListFilter,
  type ItemListOrder,
} from '../../models/catalog';
import type { Item } from '../../models/Item';
import { resolveAvatarItemImage } from '../../utils/avatarItemImageResolver';
import { HairColorPicker } from './HairColorPicker';
import { ItemImage } from './ItemImage';
import { ITEM_CATEGORIES, type HairColor } from '../../models/avatarConstants';

export type Sheet = 'filter' | 'sort' | 'hair' | { name: string; parts: Item[] };
interface Props {
  book: boolean;
  sheet: Sheet;
  close: () => void;
  hair: string;
  filters: ItemListFilter;
  apply: (filters: ItemListFilter) => void;
  order: ItemListOrder;
  onSort: (order: ItemListOrder) => void;
  onHair: (color: HairColor) => void;
}
export function CatalogSheet({
  book,
  sheet,
  close,
  hair,
  filters,
  apply,
  order,
  onSort,
  onHair,
}: Props) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(filters);
  const { itemTypeId, ...otherFilters } = draft;
  const title =
    typeof sheet === 'object'
      ? sheet.name
      : t({ filter: '필터', sort: '정렬', hair: '헤어 색상' }[sheet]);
  const [draftOrder, setDraftOrder] = useState(order);
  const detail = typeof sheet === 'object' ? sheet : null;
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={[s.overlay, detail && s.centered]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
          onPress={close}
        />
        <View
          style={detail ? s.popup : [s.sheet, { paddingBottom: Math.max(16, insets.bottom) }]}
          accessibilityViewIsModal
        >
          <View style={s.header}>
            <Text style={s.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('닫기')}
              onPress={close}
              style={s.close}
            >
              <Ionicons name="close" size={24} color={GREY[900]} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.content}>
            {sheet === 'hair' && (
              <HairColorPicker
                hideLabel
                selectedColor={hair}
                onSelectColor={(color) => {
                  onHair(color);
                  close();
                }}
              />
            )}
            {sheet === 'sort' && (
              <>
                {sortOptions.map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: value === draftOrder.sort }}
                    style={s.line}
                    onPress={() =>
                      setDraftOrder((current) =>
                        value === current.sort ? current : { sort: value, direction: 'ASC' },
                      )
                    }
                  >
                    <Text style={s.text}>{t(sortNames[value])}</Text>
                    {value === draftOrder.sort && (
                      <Ionicons name="checkmark" color={PRIMARY[900]} size={22} />
                    )}
                  </Pressable>
                ))}
                <View style={s.wrap}>
                  {directionOptions.map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: value === draftOrder.direction }}
                      style={[s.chip, value === draftOrder.direction && s.selected]}
                      onPress={() => setDraftOrder((current) => ({ ...current, direction: value }))}
                    >
                      <Text style={s.text}>{t(directionNames[value])}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {sheet === 'filter' && (
              <>
                {book && (
                  <View style={s.group}>
                    <Text style={s.label}>{t('종류')}</Text>
                    <View style={s.wrap}>
                      {[{ type: undefined, displayName: t('전체') }, ...ITEM_CATEGORIES].map(
                        ({ type, displayName }) => (
                          <Pressable
                            key={type ?? 'all'}
                            accessibilityRole="button"
                            accessibilityLabel={type == null ? t('모든 종류') : displayName}
                            accessibilityState={{ selected: itemTypeId === type }}
                            style={[s.chip, itemTypeId === type && s.selected]}
                            onPress={() =>
                              setDraft(
                                type == null ? otherFilters : { ...otherFilters, itemTypeId: type },
                              )
                            }
                          >
                            <Text style={s.text}>{displayName}</Text>
                          </Pressable>
                        ),
                      )}
                    </View>
                  </View>
                )}
                <View style={s.group}>
                  <Text style={s.label}>{t('보유 상태')}</Text>
                  <View style={s.wrap}>
                    {ownershipOptions.map((value) => {
                      const selected = draft.ownership === value;
                      return (
                        <Pressable
                          key={value}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          style={[s.chip, selected && s.selected]}
                          onPress={() => setDraft((current) => ({ ...current, ownership: value }))}
                        >
                          <Text style={s.text}>{t(ownershipNames[value])}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={s.group}>
                  <Text style={s.label}>{t('등급')}</Text>
                  <View style={s.wrap}>
                    {grades.map((value) => {
                      const selected = draft.tier === value;
                      return (
                        <Pressable
                          key={value}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          style={[s.chip, selected && s.selected]}
                          onPress={() =>
                            setDraft((current) => ({
                              ...current,
                              tier: current.tier === value ? undefined : value,
                            }))
                          }
                        >
                          <View style={[s.dot, { backgroundColor: gradeColors[value] }]} />
                          <Text style={s.text}>{t(gradeNames[value])}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}
            {detail?.parts.map((item) => {
              const image = resolveAvatarItemImage(item, hair);
              const info = [item.grade && t(gradeNames[item.grade]), item.collection, item.setName]
                .filter(Boolean)
                .join(' · ');
              return (
                <View key={item.id} style={s.line}>
                  <View style={s.thumb}>
                    {image && <ItemImage source={image} gray={!item.isOwned} />}
                  </View>
                  <View style={s.description}>
                    {item.description && <Text style={s.secondary}>{item.description}</Text>}
                    {!!info && <Text style={s.secondary}>{info}</Text>}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          {(sheet === 'filter' || sheet === 'sort') && (
            <View style={s.actions}>
              {sheet === 'filter' && (
                <Pressable
                  accessibilityRole="button"
                  style={s.reset}
                  onPress={() => setDraft(defaultItemListFilter)}
                >
                  <Text style={s.label}>{t('초기화')}</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                style={s.primary}
                onPress={() => {
                  if (sheet === 'filter') apply(draft);
                  else onSort(draftOrder);
                  close();
                }}
              >
                <Text style={s.label}>{t('적용')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  centered: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  popup: {
    width: '100%',
    maxWidth: 335,
    maxHeight: '80%',
    backgroundColor: GREY.WHITE,
    borderRadius: 16,
    paddingBottom: 8,
  },
  sheet: {
    backgroundColor: GREY.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 8,
    minHeight: 60,
  },
  title: { flex: 1, color: GREY[900], fontSize: 18, fontWeight: '700' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  group: { gap: 10, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 15, fontWeight: '600', color: GREY[900] },
  text: { fontSize: 14, color: GREY[900], flexShrink: 1 },
  secondary: { fontSize: 13, color: GREY[700] },
  description: { flex: 1, gap: 4 },
  line: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: GREY[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: GREY[200],
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selected: { borderColor: PRIMARY[900], backgroundColor: PRIMARY[50] },
  dot: { width: 12, height: 12, borderRadius: 6 },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
    borderTopWidth: 1,
    borderColor: GREY[100],
  },
  reset: {
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: GREY[100],
  },
  primary: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY[500],
    borderRadius: 12,
  },
});
