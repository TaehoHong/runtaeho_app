import { useAppTranslation } from '~/i18n';
import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '~/shared/components/typography';
import { cardShadow, PRIMARY, UI } from '~/shared/styles';

interface StartButtonProps {
  onPress: () => void;
  disabled?: boolean;
  haveRunningRecord: boolean;
}

export const StartButton: React.FC<StartButtonProps> = ({
  onPress,
  haveRunningRecord,
  disabled = false,
}) => {
  const t = useAppTranslation();
  return (
    <LinearGradient
      colors={[PRIMARY[600], '#77FFAD', '#C4FF84']}
      locations={[0, 0.52, 1]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.gradientBorder}
    >
      <TouchableOpacity
        style={styles.button}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('러닝 시작')}
        accessibilityState={{ disabled }}
      >
        <Text style={styles.subText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {haveRunningRecord ? t('다시 달려볼까요?') : t('한번 달려볼까요?')}
        </Text>
        <Text style={styles.mainText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
          {t('START !')}
        </Text>
      </TouchableOpacity>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientBorder: {
    ...cardShadow,
    alignSelf: 'stretch',
    marginHorizontal: UI.margin,
    minHeight: 102,
    borderRadius: UI.radius,
    padding: 2,
  },
  button: {
    flex: 1,
    backgroundColor: PRIMARY[50],
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    gap: UI.space,
    paddingVertical: 12,
  },
  subText: {
    fontFamily: 'Pretendard',
    fontSize: UI.label,
    fontWeight: '600',
    lineHeight: 16,
    color: UI.accent,
    textAlign: 'center',
  },
  mainText: {
    fontFamily: 'Cafe24PROUP',
    fontSize: 36,
    fontWeight: '400',
    color: UI.accent,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
});
