import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, RED } from '~/shared/styles';
import type { RunnerTitle } from '../models/Achievement';
import { CABINET } from '../models/cabinetColors';
import { saveMainTitle } from '../queries/achievementQueries';

interface TitleSheetProps {
  titles: RunnerTitle[];
  session: SessionSnapshot;
  onClose: () => void;
}

export function TitleSheet({ titles, session, onClose }: TitleSheetProps) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const [hasSaveError, setHasSaveError] = useState(false);
  const saveInFlight = useRef(false);
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  const ordered = [
    ...titles.filter((title) => title.isAcquired),
    ...titles.filter((title) => !title.isAcquired),
  ];

  async function choose(titleId: number | null) {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    setHasSaveError(false);
    try {
      await saveMainTitle(client, session, titleId);
      if (isMounted.current) onClose();
    } catch {
      if (isMounted.current && isSessionCurrent(session)) setHasSaveError(true);
    } finally {
      saveInFlight.current = false;
    }
  }

  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
        />
        <View style={styles.sheet} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          <Text style={styles.heading} accessibilityRole="header">
            {t('칭호')}
          </Text>
          {hasSaveError && (
            <Text style={styles.error} accessibilityRole="alert">
              {t('칭호를 저장하지 못했어요. 다시 시도해 주세요.')}
            </Text>
          )}
          <ScrollView
            contentContainerStyle={[styles.list, { paddingBottom: Math.max(bottom, 20) }]}
            accessibilityRole="radiogroup"
          >
            {ordered.map((title) => (
              <Pressable
                key={title.id}
                style={[styles.row, title.isMain && styles.rowSelected]}
                accessibilityRole="radio"
                accessibilityLabel={`${t(title.name)}, ${t(title.description)}`}
                accessibilityState={{ checked: title.isMain, disabled: !title.isAcquired }}
                disabled={!title.isAcquired}
                onPress={() => void choose(title.id)}
              >
                <View style={styles.rowText}>
                  <Text style={[styles.name, !title.isAcquired && styles.nameLocked]}>
                    {t(title.name)}
                  </Text>
                  <Text style={styles.description}>{t(title.description)}</Text>
                </View>
                {title.isMain && <Text style={styles.using}>{t('사용 중')}</Text>}
              </Pressable>
            ))}
            {titles.some((title) => title.isMain) && (
              <Pressable
                style={styles.hide}
                accessibilityRole="button"
                onPress={() => void choose(null)}
              >
                <Text style={styles.hideText}>{t('칭호 숨기기')}</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    maxHeight: '80%',
    paddingTop: 26,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: GREY.WHITE,
  },
  heading: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    color: GREY[900],
    textAlign: 'center',
  },
  error: { fontSize: 14, color: RED.DEFAULT, textAlign: 'center', marginTop: 8 },
  list: { paddingHorizontal: 20, paddingTop: 18, gap: 8 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: GREY[100],
  },
  rowSelected: { borderColor: PRIMARY[600], backgroundColor: PRIMARY[50] },
  rowText: { flex: 1, gap: 3 },
  name: { fontFamily: 'Cafe24PROUP', fontSize: 17, color: CABINET.frame },
  nameLocked: { color: GREY[400] },
  description: { fontSize: 13, lineHeight: 18, color: GREY[600] },
  using: { fontSize: 14, fontWeight: '700', color: PRIMARY[950] },
  hide: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  hideText: { fontSize: 15, color: GREY[700] },
});
