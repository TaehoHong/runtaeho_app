import { useAppTranslation } from '~/i18n';
/**
 * 하단 버튼 (취소 / 확인 or 구매)
 * SRP: 하단 액션 버튼만 담당
 */

import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getCategoryDisplayName } from '../../models/avatarConstants';
import { BackgroundThumbnail } from './BackgroundGrid';
import { ItemTypeId, type Item } from '../../models/Item';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface Props {
  hasChanges: boolean;
  shouldShowPurchase: boolean;
  totalPurchasePrice?: number;
  paidTotal?: number;
  selectedItems: readonly Item[];
  hairColor: string;
  onSelectItem: (item: Item) => void;
  onCancel: () => void;
  onConfirm: () => void;
  isLoading: boolean;
  cashLabel?: string | undefined;
  cashDisabled?: boolean;
}

export const BottomButtons: React.FC<Props> = ({
  hasChanges,
  shouldShowPurchase,
  totalPurchasePrice = 0,
  paidTotal = 0,
  selectedItems,
  hairColor,
  onSelectItem,
  onCancel,
  onConfirm,
  isLoading,
  cashLabel,
  cashDisabled,
}) => {
  const t = useAppTranslation();
  return (
    <View style={styles.footer}>
      {selectedItems.length > 0 && (
        <View style={styles.summary}>
          <View style={styles.selection}>
            <Text style={styles.summaryLabel}>
              {t('선택 {{count}}개', { count: selectedItems.length })}
            </Text>
            {selectedItems.map((item) => (
              <TouchableOpacity
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={t('선택한 {{category}} 수정', {
                  category:
                    item.itemType.id === ItemTypeId.BACKGROUND
                      ? t('배경')
                      : getCategoryDisplayName(item.itemType.id),
                })}
                style={styles.selectedItem}
                hitSlop={2}
                disabled={isLoading}
                onPress={() => onSelectItem(item)}
              >
                {item.itemType.id === ItemTypeId.BACKGROUND ? (
                  <View style={styles.selectedImage}>
                    <BackgroundThumbnail name={item.name} />
                  </View>
                ) : (
                  <Image
                    source={resolveAvatarItemImage(item, hairColor)}
                    style={styles.selectedImage}
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.total}>
            {(shouldShowPurchase || cashLabel) && (
              <Text style={styles.summaryLabel}>
                {t(cashLabel ? '현금 상품 별도 결제' : '총 구매 금액')}
              </Text>
            )}
            <Text style={styles.totalPrice}>
              {cashLabel
                ? t('한강 야경')
                : shouldShowPurchase
                  ? [
                      totalPurchasePrice || !paidTotal
                        ? `${totalPurchasePrice.toLocaleString()} P`
                        : null,
                      paidTotal
                        ? t('유료 재화 {{amount}}', { amount: paidTotal.toLocaleString() })
                        : null,
                    ]
                      .filter(Boolean)
                      .join('\n')
                  : hasChanges
                    ? t('추가 비용 없음')
                    : t('적용 완료')}
            </Text>
          </View>
        </View>
      )}
      <View style={styles.container}>
        <View style={styles.button}>
          <ActionButton
            variant="neutral"
            label={t('되돌리기')}
            onPress={onCancel}
            disabled={!hasChanges || isLoading}
          />
        </View>
        <View style={{ flex: 1.8 }}>
          <ActionButton
            label={cashLabel ?? (shouldShowPurchase ? t('구매 후 적용') : t('적용'))}
            onPress={onConfirm}
            disabled={!hasChanges || !!cashDisabled}
            busy={isLoading}
            spinner
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  footer: {
    backgroundColor: GREY[50],
    borderTopWidth: 1,
    borderTopColor: GREY[200],
  },
  summary: {
    paddingHorizontal: UI.margin,
    minHeight: 40,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  selection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
  },
  summaryLabel: {
    fontSize: UI.label,
    lineHeight: 18,
    color: GREY[700],
  },
  selectedItem: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedImage: {
    width: 30,
    height: 30,
    resizeMode: 'contain',
  },
  total: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginLeft: 'auto',
    gap: UI.space,
  },
  totalPrice: {
    fontSize: 16,
    lineHeight: 24,
    ...getNumberFontStyle('700'),
    color: GREY[900],
  },
  container: {
    flexDirection: 'row',
    gap: UI.space,
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
  button: { flex: 1 },
});
