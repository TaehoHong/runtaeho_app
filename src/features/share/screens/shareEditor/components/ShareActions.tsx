import { useAppTranslation } from '~/i18n';
import React from 'react';
import { StyleSheet, View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Ionicons } from '@expo/vector-icons';
import { GREY, UI } from '~/shared/styles';

interface ShareActionsProps {
  /** 공유 버튼 클릭 콜백 */
  onShare: () => void;
  /** 취소 버튼 클릭 콜백 */
  onCancel: () => void;
  /** 로딩 상태 */
  isLoading?: boolean;
  disabled?: boolean;
}

export const ShareActions: React.FC<ShareActionsProps> = ({
  onShare,
  onCancel,
  isLoading = false,
  disabled = isLoading,
}) => {
  const t = useAppTranslation();
  return (
    <View style={styles.container}>
      {/* 취소 버튼 - X 아이콘 + 텍스트 */}
      <TouchableOpacity
        style={[styles.button, styles.cancelButton, disabled && styles.buttonDisabled]}
        onPress={onCancel}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        activeOpacity={0.8}
      >
        <View style={styles.buttonContent}>
          <Ionicons name="close" size={20} color={GREY[700]} />
          <Text style={styles.cancelButtonText}>{t('취소')}</Text>
        </View>
      </TouchableOpacity>

      {/* 공유 버튼 */}
      <TouchableOpacity
        onPress={onShare}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('공유하기')}
        accessibilityState={{ disabled, busy: isLoading }}
        activeOpacity={0.8}
        style={[styles.button, styles.shareButton, disabled && styles.buttonDisabled]}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={disabled ? GREY[700] : GREY[900]} />
        ) : (
          <View style={styles.buttonContent}>
            <Ionicons name="share-social" size={20} color={disabled ? GREY[700] : GREY[900]} />
            <Text style={[styles.shareButtonText, disabled && styles.disabledText]}>
              {t('공유하기')}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: UI.space,
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
  button: {
    minHeight: UI.height,
    justifyContent: 'center',
    borderRadius: UI.radius,
  },
  buttonContent: {
    paddingHorizontal: UI.space,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: GREY[100],
  },
  cancelButtonText: {
    flexShrink: 1,
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[700],
    fontFamily: 'Pretendard-SemiBold',
  },
  shareButton: {
    flex: 2,
    backgroundColor: UI.accent,
  },
  shareButtonText: {
    flexShrink: 1,
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard-SemiBold',
  },
  buttonDisabled: {
    backgroundColor: GREY[200],
  },
  disabledText: {
    color: GREY[700],
  },
});

export default ShareActions;
