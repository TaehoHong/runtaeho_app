import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { AppSwitch } from '~/shared/components/ui/AppSwitch';
import { GREY, UI } from '~/shared/styles';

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
            <AppSwitch
              testID="chart-trend-comparison-switch"
              accessibilityLabel={t('추세 비교')}
              value={enabled}
              onValueChange={onChange}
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
    borderRadius: UI.radius,
    backgroundColor: GREY.WHITE,
    paddingHorizontal: UI.padding,
    paddingBottom: UI.space,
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
    minHeight: UI.height,
  },
  optionsTitle: {
    fontSize: UI.title,
    lineHeight: 20,
    fontWeight: '600',
    flexShrink: 1,
    color: GREY[900],
  },
  optionsCloseButton: {
    width: UI.height,
    height: UI.height,
    borderRadius: UI.height / 2,
    marginRight: -UI.space,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY[50],
  },
  optionRow: {
    minHeight: UI.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: UI.gap,
    borderTopWidth: 1,
    borderTopColor: GREY[100],
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: UI.body,
    lineHeight: 18,
    fontWeight: '500',
    color: GREY[900],
  },
});
