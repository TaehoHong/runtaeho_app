import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { BottomSheetPanel } from '~/shared/components/ui/BottomSheetPanel';
import { dialogStyle, dialogTitleStyle, GREY, PRIMARY, UI } from '~/shared/styles';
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
  const { width, fontScale } = useWindowDimensions();
  const gradeWidth = (width - 40 - (grades.length - 1) * 8) / grades.length;
  // 등급 점·간격·테두리·안쪽 여백 28을 빼고 긴 등급명도 한 줄에 들어갈 때만 4열을 쓴다.
  const wrapGrades =
    !book &&
    sheet === 'filter' &&
    grades.some((grade) => t(gradeNames[grade]).length * 14 * fontScale > gradeWidth - 28);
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
        <CatalogPanel detail={!!detail} bottomInset={insets.bottom}>
          <View style={s.header}>
            <Text style={s.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('닫기')}
              onPress={close}
              style={s.close}
              hitSlop={10}
            >
              <Ionicons name="close" size={24} color={GREY[900]} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={[s.content, sheet === 'filter' && s.filters]}>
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
                    <Text style={[s.text, !book && value === draftOrder.sort && s.checkedSort]}>
                      {t(sortNames[value])}
                    </Text>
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
                      accessibilityState={{
                        selected: value === draftOrder.direction,
                      }}
                      style={[
                        s.chip,
                        !book && s.evenChip,
                        value === draftOrder.direction && s.selected,
                      ]}
                      onPress={() =>
                        setDraftOrder((current) => ({
                          ...current,
                          direction: value,
                        }))
                      }
                    >
                      <Text
                        style={[s.text, !book && value === draftOrder.direction && s.checkedChip]}
                      >
                        {t(directionNames[value])}
                      </Text>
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
                          style={[s.chip, !book && s.evenChip, selected && s.selected]}
                          onPress={() =>
                            setDraft((current) => ({
                              ...current,
                              ownership: value,
                            }))
                          }
                        >
                          <Text style={[s.text, !book && selected && s.checkedChip]}>
                            {t(ownershipNames[value])}
                          </Text>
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
                          style={[
                            s.chip,
                            !book && s.evenChip,
                            wrapGrades && s.halfChip,
                            selected && s.selected,
                          ]}
                          onPress={() =>
                            setDraft((current) => ({
                              ...current,
                              tier: current.tier === value ? undefined : value,
                            }))
                          }
                        >
                          <View style={[s.dot, { backgroundColor: gradeColors[value] }]} />
                          <Text style={[s.text, !book && selected && s.checkedChip]}>
                            {t(gradeNames[value])}
                          </Text>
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
                <View style={s.reset}>
                  <ActionButton
                    variant="neutral"
                    label={t('초기화')}
                    onPress={() => setDraft(defaultItemListFilter)}
                  />
                </View>
              )}
              <View style={s.primary}>
                <ActionButton
                  label={t('적용')}
                  onPress={() => {
                    if (sheet === 'filter') apply(draft);
                    else onSort(draftOrder);
                    close();
                  }}
                />
              </View>
            </View>
          )}
        </CatalogPanel>
      </View>
    </Modal>
  );
}

function CatalogPanel({
  detail,
  bottomInset,
  children,
}: {
  detail: boolean;
  bottomInset: number;
  children: React.ReactNode;
}) {
  return detail ? (
    <View style={s.popup} accessibilityViewIsModal>
      {children}
    </View>
  ) : (
    <BottomSheetPanel maxHeight="80%" bottomInset={bottomInset} accessibilityViewIsModal>
      {children}
    </BottomSheetPanel>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
  },
  popup: {
    ...dialogStyle,
    maxHeight: '80%',
    borderRadius: 16,
    padding: 0,
    paddingTop: UI.margin,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
    marginBottom: 13,
    gap: UI.space,
  },
  title: { ...dialogTitleStyle, flex: 1, textAlign: 'left' },
  close: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: UI.margin, paddingBottom: 10, gap: UI.space },
  filters: { gap: UI.gap, paddingBottom: 18 },
  group: { gap: UI.space },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: UI.space },
  label: {
    fontSize: UI.body,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[900],
  },
  text: { fontSize: UI.body, color: GREY[900], flexShrink: 1 },
  checkedSort: { fontWeight: '600' },
  checkedChip: { fontWeight: '600' },
  secondary: { fontSize: UI.label, color: GREY[700] },
  description: { flex: 1, gap: 4 },
  line: {
    minHeight: UI.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: UI.radius,
    backgroundColor: GREY[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 44,
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[200],
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  evenChip: {
    flex: 1,
    paddingHorizontal: 4,
    justifyContent: 'center',
    borderColor: 'transparent',
  },
  halfChip: { flexBasis: '40%' },
  selected: { borderColor: PRIMARY[900], backgroundColor: PRIMARY[50] },
  dot: { width: 12, height: 12, borderRadius: 6 },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: UI.margin,
    paddingTop: 12,
    gap: UI.space,
    borderTopWidth: 1,
    borderColor: GREY[100],
  },
  reset: { minWidth: 80 },
  primary: { flex: 1 },
});
