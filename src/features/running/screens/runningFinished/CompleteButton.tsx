import { useAppTranslation } from '~/i18n';
import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { PRIMARY, GREY } from '~/shared/styles';

interface CompleteButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const CompleteButton: React.FC<CompleteButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  const completeButtonColor = disabled ? GREY[300] : PRIMARY[600]; // 비활성화 시 회색, 활성화 시 녹색

  return (
    <TouchableOpacity
      style={[styles.button, { backgroundColor: completeButtonColor }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('확인')}
      accessibilityState={{ disabled }}
      activeOpacity={disabled ? 1 : 0.7}
    >
      <Text style={[styles.text, disabled && styles.textDisabled]}>{t('확인')}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 46,
    width: 90,
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontSize: 14,
    fontWeight: '700',
    color: GREY.WHITE,
  },
  textDisabled: {
    color: GREY[400],
  },
});
