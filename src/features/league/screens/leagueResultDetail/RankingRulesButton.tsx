import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { NativeText as Text } from '~/shared/components/typography';
import { cardShadow, GREY, UI } from '~/shared/styles';

const BUTTON_SIZE = 44;

export function RankingRulesButton() {
  const t = useAppTranslation();
  const { height, width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [anchorY, setAnchorY] = useState<number | null>(null);
  const close = () => setAnchorY(null);

  // Keep the help outside the measured list header, even when it scrolls with enlarged text.
  const center = Math.min(anchorY ?? 0, height - insets.bottom);
  const offset = BUTTON_SIZE / 2 + 6;
  const belowSpace = height - insets.bottom - center;
  const aboveSpace = center - insets.top;
  const minimumSpace = offset + 3 * UI.padding + 3 * 21 * fontScale;
  const above = belowSpace < minimumSpace && aboveSpace > belowSpace;
  const available = above ? aboveSpace : belowSpace;

  return (
    <>
      <Pressable
        style={styles.button}
        onPress={(event) => {
          if (anchorY !== null) return close();
          const touch = event?.nativeEvent;
          setAnchorY(touch?.pageY ? touch.pageY - touch.locationY + BUTTON_SIZE / 2 : height / 2);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('순위 집계 안내')}
        accessibilityState={{ expanded: anchorY !== null }}
      >
        <Ionicons name="information-circle-outline" size={20} color={GREY[600]} />
      </Pressable>
      {anchorY !== null && (
        <Modal transparent statusBarTranslucent onRequestClose={close}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('닫기')}
          />
          <View
            onAccessibilityEscape={close}
            style={[
              styles.popover,
              {
                width: Math.min(312, width - insets.left - insets.right - 2 * UI.margin),
                right: insets.right + UI.margin,
                maxHeight: available - offset - 16,
              },
              above ? { bottom: height - center + offset } : { top: center + offset },
            ]}
          >
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.description}>
                {t(
                  '업로드 시각이 아닌 실제 러닝 종료 시각으로 집계해요. 시즌을 넘겨 달리면 종료한 시즌에 전체 거리가 반영돼요.',
                )}
              </Text>
            </ScrollView>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popover: {
    ...cardShadow,
    position: 'absolute',
    backgroundColor: GREY.WHITE,
    borderRadius: UI.radius,
  },
  content: { padding: 16 },
  description: {
    fontSize: UI.body,
    lineHeight: 21,
    color: GREY[700],
  },
});
