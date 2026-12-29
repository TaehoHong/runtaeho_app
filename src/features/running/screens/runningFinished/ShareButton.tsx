import { useAppTranslation } from '~/i18n';
/**
 * ShareButton Component
 * 러닝 기록 공유 버튼
 */

import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from '~/shared/components/typography';
import { Ionicons } from '@expo/vector-icons';
import { PRIMARY, GREY, UI } from '~/shared/styles';

interface ShareButtonProps {
  /** 버튼 클릭 콜백 */
  onPress: () => void;
  /** 비활성화 상태 */
  disabled?: boolean;
}

export const ShareButton: React.FC<ShareButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('공유하기')}
      accessibilityState={{ disabled }}
      activeOpacity={0.8}
    >
      <Ionicons
        accessible={false}
        name="share-social-outline"
        size={18}
        color={disabled ? GREY[400] : PRIMARY[950]}
      />
      <Text style={[styles.buttonText, disabled && styles.buttonTextDisabled]}>
        {t('공유하기')}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flex: 1,
    paddingHorizontal: UI.space,
    minHeight: UI.height,
    borderRadius: UI.radius,
    backgroundColor: GREY.WHITE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: UI.body,
    fontWeight: '600',
    color: PRIMARY[950],
    flexShrink: 1,
    lineHeight: 20,
    textAlign: 'center',
  },
  buttonTextDisabled: {
    color: GREY[400],
  },
});

export default ShareButton;
