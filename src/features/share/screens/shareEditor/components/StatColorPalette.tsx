import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutRectangle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTranslation } from '~/i18n';
import { GREY } from '~/shared/styles';

const COLORS = [
  { label: '검정', value: GREY[900] },
  { label: '흰색', value: GREY.WHITE },
  { label: '네이비', value: '#182C5A' },
  { label: '딥 그린', value: '#075039' },
  { label: '버건디', value: '#782041' },
  { label: '레몬', value: '#FFED86' },
] as const;

export const isLightInk = (color: string) => color === GREY.WHITE || color === '#FFED86';

interface StatColorPaletteProps {
  anchor: LayoutRectangle;
  above: boolean;
  selected: string;
  onSelect: (color: string) => void;
  onDismiss: () => void;
}

const HEIGHT = 52;
const GAP = 14;

export function StatColorPalette({
  anchor,
  above,
  selected,
  onSelect,
  onDismiss,
}: StatColorPaletteProps) {
  const t = useAppTranslation();
  const { width, height } = useWindowDimensions();
  const paletteWidth = Math.min(280, width - 24);
  const belowY = anchor.y + anchor.height + GAP;
  const aboveY = anchor.y - HEIGHT - GAP;
  const showAbove = aboveY >= 48 && (above || belowY + HEIGHT > height - 40);
  const top = Math.max(48, Math.min(height - HEIGHT - 40, showAbove ? aboveY : belowY));
  const center = anchor.x + anchor.width / 2 - (width - paletteWidth) / 2;
  const pointer = Math.max(24, Math.min(paletteWidth - 24, center));

  return (
    <Modal transparent statusBarTranslucent visible onRequestClose={onDismiss}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={t('닫기')}
        onPress={onDismiss}
      />
      <View
        style={[styles.palette, { top, width: paletteWidth }]}
        onAccessibilityEscape={onDismiss}
      >
        <View style={[styles.pointer, { left: pointer - 6, top: showAbove ? HEIGHT - 6 : -6 }]} />
        {COLORS.map(({ label, value }) => {
          const active = selected === value;
          return (
            <Pressable
              key={label}
              style={styles.target}
              accessibilityRole="button"
              accessibilityLabel={t(label)}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(value)}
            >
              <View style={[styles.ring, active && styles.selected]}>
                <View style={[styles.swatch, { backgroundColor: value }]}>
                  {active && (
                    <Ionicons
                      name="checkmark"
                      size={17}
                      color={isLightInk(value) ? GREY[900] : GREY.WHITE}
                    />
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  palette: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    height: HEIGHT,
    paddingHorizontal: 8,
    borderRadius: HEIGHT / 2,
    backgroundColor: GREY.WHITE,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  pointer: {
    position: 'absolute',
    width: 12,
    height: 12,
    transform: [{ rotate: '45deg' }],
    backgroundColor: GREY.WHITE,
  },
  target: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ring: { padding: 3, borderWidth: 1.5, borderColor: 'transparent', borderRadius: 20 },
  selected: { borderColor: GREY[900] },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
