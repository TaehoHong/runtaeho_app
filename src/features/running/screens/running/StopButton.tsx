import { useAppTranslation } from '~/i18n';
import React from 'react';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { GREY } from '~/shared/styles';
import { runningControlButtonStyle } from './runningControlButtonStyle';

interface StopButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const StopButton: React.FC<StopButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('러닝 종료')}
      accessibilityState={{ disabled }}
      activeOpacity={0.8}
    >
      <View style={styles.stopIcon} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    ...runningControlButtonStyle,
    backgroundColor: '#888888',
  },
  stopIcon: {
    width: 20,
    height: 20,
    backgroundColor: GREY.WHITE,
    borderRadius: 2,
  },
});
