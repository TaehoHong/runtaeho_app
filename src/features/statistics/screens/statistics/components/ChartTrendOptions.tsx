import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { GREY, PRIMARY } from '~/shared/styles';

interface ChartTrendOptionsProps {
  showButton: boolean;
  enabled: boolean;
  onChange?: ((enabled: boolean) => void) | undefined;
}

const CHART_CARD_TOP = 16;
const CHART_CARD_RIGHT = 20;
const CHART_OPTIONS_BUTTON_TOP = CHART_CARD_TOP + 8;
const CHART_OPTIONS_BUTTON_RIGHT = CHART_CARD_RIGHT + 12;

export function ChartTrendOptions({ showButton, enabled, onChange }: ChartTrendOptionsProps) {
  const t = useAppTranslation();
  const [isChartOptionsVisible, setIsChartOptionsVisible] = useState(false);

  return (
    <>
      {showButton && (
        <View testID="chart-options-button-wrap" style={styles.optionsButtonWrap}>
          <TouchableOpacity
            testID="chart-options-button"
            accessibilityRole="button"
            accessibilityLabel={t('차트 옵션')}
            accessibilityState={{ expanded: isChartOptionsVisible }}
            style={styles.optionsButton}
            activeOpacity={0.75}
            onPress={() => setIsChartOptionsVisible((visible) => !visible)}
          >
            <Ionicons name="options-outline" size={18} color={GREY[700]} />
          </TouchableOpacity>
        </View>
      )}

      {isChartOptionsVisible && (
        <View testID="chart-options-popover" style={styles.optionsPopover}>
          <View style={styles.popoverArrow} />
          <View style={styles.optionsHeader}>
            <Text style={styles.optionsTitle}>{t('차트 옵션')}</Text>
            <TouchableOpacity
              testID="chart-options-close-button"
              accessibilityRole="button"
              accessibilityLabel={t('차트 옵션 닫기')}
              style={styles.optionsCloseButton}
              activeOpacity={0.75}
              onPress={() => setIsChartOptionsVisible(false)}
            >
              <Ionicons name="close" size={20} color={GREY[700]} />
            </TouchableOpacity>
          </View>
          <View style={styles.optionRow}>
            <View style={styles.optionText}>
              <Text style={styles.optionTitle}>{t('추세 비교')}</Text>
            </View>
            <Switch
              testID="chart-trend-comparison-switch"
              accessibilityLabel={t('추세 비교')}
              value={enabled}
              onValueChange={onChange}
              trackColor={{ false: GREY[200], true: PRIMARY[200] }}
              thumbColor={enabled ? PRIMARY[600] : GREY.WHITE}
              ios_backgroundColor={GREY[200]}
            />
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  optionsButtonWrap: {
    position: 'absolute',
    top: CHART_OPTIONS_BUTTON_TOP,
    right: CHART_OPTIONS_BUTTON_RIGHT,
    zIndex: 20,
  },
  optionsButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  optionsPopover: {
    position: 'absolute',
    top: CHART_OPTIONS_BUTTON_TOP + 44,
    right: CHART_OPTIONS_BUTTON_RIGHT,
    width: 184,
    borderRadius: 8,
    backgroundColor: GREY.WHITE,
    paddingHorizontal: 12,
    paddingBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
    zIndex: 21,
  },
  popoverArrow: {
    position: 'absolute',
    top: -6,
    right: 14,
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: GREY.WHITE,
    transform: [{ rotate: '45deg' }],
  },
  optionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 42,
  },
  optionsTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '800',
    color: GREY[900],
  },
  optionsCloseButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[50],
  },
  optionRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: GREY[100],
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: GREY[900],
  },
});
