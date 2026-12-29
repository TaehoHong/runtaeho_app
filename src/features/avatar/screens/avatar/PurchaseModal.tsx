import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useAppTranslation } from '~/i18n';
/**
 * 구매 확인 모달
 * SRP: 구매 확인 UI만 담당
 */

import React from 'react';
import {
  Image,
  type ImageSourcePropType,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Item } from '../../models/Item';
import { getCategoryDisplayName } from '../../models/avatarConstants';
import { resolveAvatarItemImage } from '~/features/avatar/utils/avatarItemImageResolver';
import { Icon } from '~/shared/components/ui';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogStyle, dialogTitleStyle, GREY, PRIMARY, RED, UI } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface Props {
  visible: boolean;
  items: readonly Item[];
  hairColor: string;
  totalPrice: number;
  currentPoints: number;
  remainingPoints: number;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading: boolean;
}

export const PurchaseModal: React.FC<Props> = ({
  visible,
  items,
  hairColor,
  totalPrice,
  currentPoints,
  remainingPoints,
  onConfirm,
  onCancel,
  isLoading,
}) => {
  const t = useAppTranslation();
  const onDismiss = useForceUpdateModalDismissal(visible, onCancel);
  function getItemImage(item: Item): ImageSourcePropType | undefined {
    return resolveAvatarItemImage(item, hairColor);
  }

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
      {/* Dimmed Background */}
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onCancel}
        disabled={isLoading}
      >
        {/* Modal Content */}
        <TouchableOpacity
          style={styles.modalWidth}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <ScrollView style={styles.modal}>
            {/* Title */}
            <Text accessibilityRole="header" style={dialogTitleStyle}>
              {t('구매 확인')}
            </Text>

            {/* Items Preview */}
            <View style={styles.itemsContainer}>
              {items.map((item) => {
                const itemImage = getItemImage(item);
                return (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemImageContainer}>
                      {itemImage && <Image source={itemImage} style={styles.itemImage} />}
                    </View>
                    <Text style={styles.itemName}>{getCategoryDisplayName(item.itemType.id)}</Text>
                    <View style={styles.itemPriceContainer}>
                      <Icon name="point" size={24} />
                      <Text
                        style={styles.itemPrice}
                        accessibilityLabel={`${item.point.toLocaleString()} P`}
                      >
                        {item.point.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Points Calculation */}
            <View>
              <View style={styles.divider} />

              <View style={styles.pointRow}>
                <Text style={styles.pointLabel}>{t('보유 포인트')}</Text>
                <Text style={styles.pointValue}>{currentPoints.toLocaleString()} P</Text>
              </View>

              <View style={styles.pointRow}>
                <Text style={styles.pointLabel}>{t('총 구매 금액')}</Text>
                <Text style={[styles.pointValue, styles.pointDecrease]}>
                  -{totalPrice.toLocaleString()} P
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.pointRow}>
                <Text style={[styles.pointLabel, styles.pointLabelBold]}>{t('잔여 포인트')}</Text>
                <Text style={[styles.pointValue, styles.remainingPoints]}>
                  {remainingPoints.toLocaleString()} P
                </Text>
              </View>
            </View>
          </ScrollView>
          <DialogActions
            cancel={{ label: t('취소'), onPress: onCancel, disabled: isLoading }}
            confirm={{
              label: t('구매 후 적용'),
              onPress: onConfirm,
              busy: isLoading,
              spinner: true,
            }}
          />
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
  },
  modalWidth: {
    ...dialogStyle,
    maxHeight: '90%',
    borderRadius: 16,
    gap: UI.gap,
  },
  modal: {
    flexGrow: 0,
    flexShrink: 1,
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
  itemPriceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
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
