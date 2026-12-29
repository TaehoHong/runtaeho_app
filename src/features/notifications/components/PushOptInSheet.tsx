import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { queryKeys } from '~/services/queryClient';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import {
  cardStyle,
  dialogTitleStyle,
  GREY,
  sheetHandleStyle,
  sheetStyle,
  UI,
} from '~/shared/styles';
import { enablePush } from '../services/pushOptIn';

interface PushOptInSheetProps {
  session: SessionSnapshot;
  onClose: () => void;
}

export function PushOptInSheet({ session, onClose }: PushOptInSheetProps) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const [isEnabling, setIsEnabling] = useState(false);
  const enableInFlight = useRef(false);

  function skip() {
    if (!enableInFlight.current) onClose();
  }

  async function enable() {
    if (enableInFlight.current) return;
    enableInFlight.current = true;
    setIsEnabling(true);
    try {
      if (await enablePush(session)) {
        void client.invalidateQueries({ queryKey: queryKeys.notifications.all });
      }
    } catch {
      if (isSessionCurrent(session)) {
        Alert.alert(
          translateNow('설정 변경 실패'),
          translateNow('알림을 켜지 못했어요. 알림 설정에서 다시 켜주세요.'),
        );
      }
    }
    onClose();
  }

  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={skip}>
      <View style={styles.overlay}>
        <View
          style={[styles.sheet, { paddingBottom: Math.max(bottom, UI.margin) + UI.space }]}
          accessibilityViewIsModal
          onAccessibilityEscape={skip}
        >
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <View style={sheetHandleStyle} />
            <Text
              style={dialogTitleStyle}
              accessibilityRole="header"
              lineBreakStrategyIOS="hangul-word"
            >
              {t('리그 결과가 나오면\n바로 알려드릴게요')}
            </Text>
            <View style={styles.preview} accessible>
              <Image source={require('assets/images/icon.png')} style={styles.icon} />
              <View style={styles.previewText}>
                <Text style={styles.previewTitle}>{t('리그 결과가 나왔어요')}</Text>
                <Text style={styles.previewBody}>{t('이번 리그 최종 순위는 3위예요.')}</Text>
              </View>
            </View>
            <Text style={styles.reminder}>{t('며칠 쉬면 다시 달릴 시간도 알려드려요.')}</Text>
            <View style={styles.actions}>
              <ActionButton
                label={t('알림 받기')}
                busy={isEnabling}
                spinner
                onPress={() => void enable()}
              />
              <ActionButton
                variant="muted"
                label={t('나중에 하기')}
                disabled={isEnabling}
                onPress={skip}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: UI.backdrop },
  sheet: { ...sheetStyle, maxHeight: '88%' },
  content: { paddingHorizontal: UI.margin },
  preview: {
    ...cardStyle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
    paddingVertical: 15,
    marginTop: 15,
    backgroundColor: UI.background,
  },
  icon: { width: 42, height: 42, borderRadius: 10 },
  previewText: { flex: 1 },
  previewTitle: { fontSize: UI.body, lineHeight: 20, fontWeight: '600', color: GREY[900] },
  previewBody: { fontSize: UI.body, lineHeight: 20, color: GREY[800] },
  reminder: {
    fontSize: UI.body,
    lineHeight: 20,
    color: GREY[700],
    textAlign: 'center',
    marginVertical: UI.gap,
  },
  actions: { gap: UI.space },
});
