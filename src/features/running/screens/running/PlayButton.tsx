import { useAppTranslation } from '~/i18n';
import React from 'react';
import { GREY, UI } from '~/shared/styles';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { runningControlButtonStyle } from './runningControlButtonStyle';

interface PlayButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const PlayButton: React.FC<PlayButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('러닝 재개')}
      accessibilityState={{ disabled }}
      activeOpacity={0.8}
    >
      {/* 삼각형(▶) 아이콘 - Figma 디자인 */}
      <View style={styles.playIcon} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    ...runningControlButtonStyle,
    backgroundColor: UI.accent,
  },
  playIcon: {
    width: 0,
    height: 0,
    marginLeft: 1,
    borderLeftWidth: 20,
    borderTopWidth: 11,
    borderBottomWidth: 11,
    borderLeftColor: GREY.WHITE,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
});
