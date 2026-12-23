import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { t as translateNow, useAppTranslation } from '~/i18n';
import { queryKeys } from '~/services/queryClient';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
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
          style={[styles.sheet, { paddingBottom: Math.max(bottom, 20) }]}
          accessibilityViewIsModal
          onAccessibilityEscape={skip}
        >
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <Text
              style={styles.title}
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
            <Pressable
              style={({ pressed }) => [styles.button, (pressed || isEnabling) && styles.inactive]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isEnabling, busy: isEnabling }}
              disabled={isEnabling}
              onPress={() => void enable()}
            >
              {isEnabling ? (
                <ActivityIndicator color={GREY[900]} />
              ) : (
                <Text style={styles.buttonText}>{t('알림 받기')}</Text>
              )}
            </Pressable>
            <Pressable
              style={styles.skip}
              accessibilityRole="button"
              disabled={isEnabling}
              onPress={skip}
            >
              <Text style={styles.skipText}>{t('나중에 하기')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: GREY.WHITE,
  },
  content: { paddingHorizontal: 24, paddingTop: 28 },
  title: { fontSize: 21, lineHeight: 28, fontWeight: '700', color: GREY[900], textAlign: 'center' },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginTop: 22,
    borderRadius: 20,
    backgroundColor: GREY[100],
  },
  icon: { width: 42, height: 42, borderRadius: 10 },
  previewText: { flex: 1 },
  previewTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: GREY[900] },
  previewBody: { fontSize: 14, lineHeight: 19, color: GREY[800] },
  reminder: {
    fontSize: 14,
    lineHeight: 20,
    color: GREY[700],
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 24,
  },
  button: {
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: PRIMARY[600],
  },
  buttonText: { fontSize: 17, fontWeight: '700', color: GREY[900] },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  skipText: { fontSize: 15, fontWeight: '500', color: GREY[700] },
  inactive: { opacity: 0.5 },
});
