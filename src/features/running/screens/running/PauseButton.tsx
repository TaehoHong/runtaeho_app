import { useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY, UI } from '~/shared/styles';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { runningControlButtonStyle } from './runningControlButtonStyle';

interface PauseButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const PauseButton: React.FC<PauseButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('러닝 일시정지')}
      accessibilityState={{ disabled }}
      activeOpacity={0.8}
    >
      <View style={styles.iconContainer}>
        <View style={styles.pauseBar} />
        <View style={styles.pauseBar} />
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    ...runningControlButtonStyle,
    backgroundColor: UI.accent,
  },
  iconContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  pauseBar: {
    width: 4,
    height: 20,
    backgroundColor: GREY[900],
    borderRadius: 2,
  },
});
