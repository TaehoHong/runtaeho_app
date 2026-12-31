import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useAppTranslation } from '~/i18n';
/**
 * 구매 확인 모달
 * SRP: 구매 확인 UI만 담당
 */

import React from 'react';
import { Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BibIcon } from '~/features/billing/components/BibChargeOptions';
import { BackgroundThumbnail } from './BackgroundGrid';
import { ItemTypeId, type Item } from '../../models/Item';
import { getCategoryDisplayName } from '../../models/avatarConstants';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { paymentLabel, paymentOptions } from '../../models/itemPurchase';
import { Icon } from '~/shared/components/ui';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogTitleStyle, GREY, PRIMARY, RED, UI } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface Props {
  visible: boolean;
  onCharge?: (() => void) | undefined;
  sheet?: React.ReactNode;
  items: readonly Item[];
  hairColor: string;
  totalPrice: number;
  paidTotal: number;
  paidBalance: number | undefined;
  retryBalance: (() => void) | undefined;
  paidItemIds: ReadonlySet<number>;
  canConfirm: boolean;
  onSelectPayment: (itemId: number, paid: boolean) => void;
  currentPoints: number;
  remainingPoints: number;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading: boolean;
}

export const PurchaseModal: React.FC<Props> = ({
  visible,
  onCharge,
  sheet,
  items,
  hairColor,
  totalPrice,
  paidTotal,
  paidBalance,
  retryBalance,
  paidItemIds,
  canConfirm,
  onSelectPayment,
  currentPoints,
  remainingPoints,
  onConfirm,
  onCancel,
  isLoading,
}) => {
  const t = useAppTranslation();
  const onDismiss = useForceUpdateModalDismissal(visible, onCancel);
  const shortage =
    paidTotal > 0 && paidBalance !== undefined ? Math.max(0, paidTotal - paidBalance) : 0;
  const canCharge = shortage > 0 && remainingPoints >= 0 && !!onCharge;

  return (
    <Modal
      visible={visible}
      onDismiss={onDismiss}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isLoading) onCancel();
      }}
    >
      {sheet ?? (
        <DialogPanel
          radius={16}
          style={styles.modalWidth}
          onBackdropPress={onCancel}
          backdropDisabled={isLoading}
        >
          <DialogScrollBody>
            {/* Title */}
            <Text accessibilityRole="header" style={dialogTitleStyle}>
              {t('구매 확인')}
            </Text>

            {/* Items Preview */}
            <View style={styles.itemsContainer}>
              {items.map((item) => {
                const background = item.itemType.id === ItemTypeId.BACKGROUND;
                const itemImage = background ? undefined : resolveAvatarItemImage(item, hairColor);
                const options = paymentOptions(item);
                return (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemImageContainer}>
                      {background && <BackgroundThumbnail name={item.name} />}
                      {itemImage && <Image source={itemImage} style={styles.itemImage} />}
                    </View>
                    <Text style={styles.itemName}>
                      {background
                        ? t(item.displayName || item.name)
                        : getCategoryDisplayName(item.itemType.id)}
                    </Text>
                    <View style={styles.itemPriceContainer}>
                      {options.map((option) => {
                        const paid = option.paymentMethod === 'PAID_CURRENCY';
                        const label = paymentLabel(option, t);
                        if (options.length === 1 && option.paymentMethod === 'POINT') {
                          return (
                            <View key={item.id} style={styles.pointPrice}>
                              <Icon name="point" size={24} />
                              <Text style={styles.itemPrice} accessibilityLabel={label}>
                                {option.price.toLocaleString()}
                              </Text>
                            </View>
                          );
                        }
                        if (options.length === 1)
                          return (
                            <View key={item.id} style={styles.pointPrice}>
                              {paid && <BibIcon />}
                              <Text style={styles.itemPrice}>{label}</Text>
                            </View>
                          );
                        const selected = paidItemIds.has(item.id) === paid;
                        return (
                          <TouchableOpacity
                            key={option.paymentMethod}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={`${item.displayName ?? item.name}, ${label}`}
                            disabled={isLoading}
                            style={[styles.option, selected && styles.selectedOption]}
                            onPress={() => onSelectPayment(item.id, paid)}
                          >
                            <Text style={styles.itemPrice}>{label}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Points Calculation */}
            <View>
              <View style={styles.divider} />
              {(totalPrice > 0 || paidTotal === 0) && (
                <>
                  {' '}
                  <View style={styles.pointRow}>
                    <Text style={styles.pointLabel}>{t('보유 포인트')}</Text>
                    <Text style={styles.pointValue}>{currentPoints.toLocaleString()} P</Text>
                  </View>
                  <View style={styles.pointRow}>
                    <Text style={styles.pointLabel}>
                      {paidTotal > 0 ? t('사용할 포인트') : t('총 구매 금액')}
                    </Text>
                    <Text style={[styles.pointValue, styles.pointDecrease]}>
                      {totalPrice > 0 ? '-' : ''}
                      {totalPrice.toLocaleString()} P
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.pointRow}>
                    <Text style={[styles.pointLabel, styles.pointLabelBold]}>
                      {t('잔여 포인트')}
                    </Text>
                    <Text style={[styles.pointValue, styles.remainingPoints]}>
                      {remainingPoints.toLocaleString()} P
                    </Text>
                  </View>
                </>
              )}{' '}
              {remainingPoints < 0 && (
                <Text style={styles.pointDecrease}>{t('포인트가 부족합니다.')}</Text>
              )}
              {paidTotal > 0 && (
                <>
                  <View style={styles.pointRow}>
                    <Text style={styles.pointLabel}>{t('빕')}</Text>
                    <Text style={styles.pointValue}>
                      {paidBalance === undefined
                        ? '—'
                        : shortage
                          ? t('보유 {{before}}개 · 필요 {{amount}}개', {
                              before: paidBalance.toLocaleString(),
                              amount: paidTotal.toLocaleString(),
                            })
                          : t('{{before}}개 → {{after}}개', {
                              before: paidBalance.toLocaleString(),
                              after: (paidBalance - paidTotal).toLocaleString(),
                            })}
                    </Text>
                  </View>
                  {retryBalance && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={retryBalance}
                      style={styles.option}
                    >
                      <Text style={styles.itemPrice}>{t('유료 재화 잔액 다시 조회')}</Text>
                    </TouchableOpacity>
                  )}
                  {paidBalance !== undefined && paidBalance < paidTotal && (
                    <Text style={styles.pointDecrease}>
                      {t('빕 {{amount}}개가 부족해요', { amount: shortage.toLocaleString() })}
                    </Text>
                  )}
                </>
              )}
            </View>
          </DialogScrollBody>
          <DialogActions
            cancel={{ label: t('취소'), onPress: onCancel, disabled: isLoading }}
            confirm={{
              label: t(canCharge ? '빕 충전하기' : '구매 후 적용'),
              onPress: canCharge ? onCharge : onConfirm,
              disabled: !canCharge && !canConfirm,
              busy: isLoading,
              spinner: true,
            }}
          />
        </DialogPanel>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalWidth: {
    maxHeight: '90%',
    gap: UI.gap,
  },
  itemsContainer: {
    marginTop: UI.space,
    marginBottom: UI.gap,
    gap: UI.space,
    alignItems: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  itemImageContainer: {
    width: 56,
    height: 56,
    borderRadius: UI.radius,
    backgroundColor: GREY.WHITE,
    borderWidth: 1,
    borderColor: GREY[250],
    padding: 8,
    overflow: 'hidden',
  },
  itemImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  itemPriceContainer: { gap: 4 },
  pointPrice: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  option: {
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[250],
    paddingHorizontal: UI.gap,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedOption: { borderColor: PRIMARY[500], backgroundColor: PRIMARY[50] },
  itemName: {
    flex: 1,
    color: GREY[900],
    fontSize: UI.label,
    marginHorizontal: 8,
  },
  priceIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: PRIMARY[500],
  },
  itemPrice: {
    fontSize: 16,
    ...getNumberFontStyle('600'),
    color: GREY[900],
  },
  divider: {
    height: 1,
    backgroundColor: GREY[200],
    marginVertical: 0,
  },
  pointRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    gap: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
  },
  pointLabel: {
    fontSize: UI.title,
    fontWeight: '400',
    color: GREY[900],
  },
  pointLabelBold: {
    fontWeight: '700',
  },
  pointValue: {
    marginLeft: 'auto',
    fontSize: UI.title,
    ...getNumberFontStyle('400'),
    color: GREY[900],
  },
  pointDecrease: {
    color: RED[300],
  },
  remainingPoints: {
    fontSize: UI.title,
    ...getNumberFontStyle('700'),
  },
});
