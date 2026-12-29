import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import {
  dialogTitleStyle,
  GREY,
  PRIMARY,
  RED,
  sheetHandleStyle,
  sheetStyle,
  UI,
} from '~/shared/styles';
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
          <View style={sheetHandleStyle} />
          <Text style={dialogTitleStyle} accessibilityRole="header">
            {t('칭호')}
          </Text>
          {hasSaveError && (
            <Text style={styles.error} accessibilityRole="alert">
              {t('칭호를 저장하지 못했어요. 다시 시도해 주세요.')}
            </Text>
          )}
          <ScrollView
            contentContainerStyle={[
              styles.list,
              { paddingBottom: Math.max(bottom, UI.margin) + UI.space },
            ]}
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
              <ActionButton
                variant="muted"
                label={t('칭호 숨기기')}
                onPress={() => void choose(null)}
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: UI.backdrop },
  sheet: { ...sheetStyle, maxHeight: '80%' },
  error: { fontSize: UI.body, color: RED.DEFAULT, textAlign: 'center', marginTop: 8 },
  list: { paddingHorizontal: UI.margin, paddingTop: 13, gap: UI.space },
  row: {
    minHeight: 63,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: UI.padding,
    paddingVertical: 9,
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowSelected: { borderColor: UI.accent, backgroundColor: PRIMARY[50] },
  rowText: { flex: 1, gap: 3 },
  name: { fontFamily: 'Cafe24PROUP', fontSize: 17, color: CABINET.frame },
  nameLocked: { color: GREY[600] },
  description: { fontSize: UI.label, lineHeight: 21, color: GREY[600] },
  using: { fontSize: UI.body, fontWeight: '700', color: PRIMARY[950] },
});
