import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { listAvatarStyle } from '~/features/character/components/listAvatarStyle';
import { useAvatarThumbnail } from '~/features/character/skia/useAvatarThumbnail';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogStyle, dialogTitleStyle, GREY, UI } from '~/shared/styles';
import type { RunnerSummary } from '../models/Follow';

export function FollowTabs<T extends string>({
  tabs,
  variant = 'friends',
  selected,
  onSelect,
}: {
  tabs: readonly { value: T; label: string }[];
  variant?: 'friends' | 'league';
  selected: T;
  onSelect: (value: T) => void;
}) {
  const league = variant === 'league';
  return (
    <View style={[styles.tabs, league && styles.leagueTabs]} accessibilityRole="tablist">
      {tabs.map(({ value, label }) => (
        <Pressable
          key={value}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === value }}
          onPress={() => onSelect(value)}
          style={[styles.tab, league && styles.leagueTab]}
        >
          <Text
            style={[
              styles.tabLabel,
              league && styles.leagueLabel,
              selected === value && styles.tabLabelSelected,
              league && selected === value && styles.leagueSelected,
            ]}
          >
            {label}
          </Text>
          {selected === value && (
            <View style={[styles.underline, league && styles.leagueUnderline]} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

export function RunnerAvatar({ runner, size = 50 }: { runner: RunnerSummary; size?: number }) {
  const uri = useAvatarThumbnail(runner.avatar);
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image
        accessible={false}
        source={uri ? { uri } : require('assets/images/default-profile-image.png')}
        recyclingKey={String(runner.id)}
        style={[{ width: size, height: size }, uri && size === 50 && listAvatarStyle]}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
    </View>
  );
}

export function FollowStatus({
  title,
  detail,
  children,
  announce,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
  announce?: boolean;
}) {
  return (
    <View style={styles.status}>
      <Text
        style={[styles.statusTitle, announce && styles.errorTitle]}
        accessibilityRole={announce ? 'alert' : undefined}
      >
        {title}
      </Text>
      {detail && <Text style={styles.detail}>{detail}</Text>}
      {children && <View style={styles.statusAction}>{children}</View>}
    </View>
  );
}

export function FollowConfirmation({
  title,
  message,
  action,
  busy,
  error,
  onCancel,
  onConfirm,
  children,
}: {
  title: string;
  message: string;
  action: string;
  busy: boolean;
  error?: string | undefined;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const t = useAppTranslation();
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <ScrollView contentContainerStyle={styles.dialogScroll} bounces={false}>
          <View style={styles.dialog} accessibilityViewIsModal onAccessibilityEscape={onCancel}>
            {children}
            <Text accessibilityRole="header" style={dialogTitleStyle}>
              {title}
            </Text>
            <Text style={styles.dialogBody}>{message}</Text>
            {error && (
              <Text accessibilityRole="alert" style={styles.dialogBody}>
                {error}
              </Text>
            )}
            <View style={styles.actions}>
              <DialogActions
                cancel={{ label: t('취소'), disabled: busy, onPress: onCancel }}
                confirm={{
                  label: busy ? t('처리 중...') : action,
                  busy,
                  disabled: busy,
                  onPress: onConfirm,
                }}
              />
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    backgroundColor: UI.background,
    borderBottomWidth: 1,
    borderBottomColor: GREY[100],
  },
  leagueTabs: { backgroundColor: GREY.WHITE },
  tab: {
    flex: 1,
    minHeight: UI.height,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.space,
    paddingVertical: 10,
  },
  tabLabel: { color: GREY[700], fontSize: UI.body, textAlign: 'center' },
  leagueTab: { paddingHorizontal: 0 },
  tabLabelSelected: { color: GREY[900], fontWeight: '600' },
  leagueLabel: { color: GREY[600], fontSize: UI.title },
  leagueSelected: { fontWeight: '700' },
  leagueUnderline: { width: '100%' },
  underline: {
    position: 'absolute',
    bottom: 0,
    width: 76,
    height: 3,
    backgroundColor: UI.accent,
  },
  avatar: { backgroundColor: GREY[100], overflow: 'hidden' },
  status: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
    paddingVertical: 24,
    gap: UI.space,
  },
  statusTitle: { color: GREY[700], fontSize: UI.body, textAlign: 'center' },
  errorTitle: { color: GREY[900], fontSize: UI.title, fontWeight: '600' },
  detail: { color: GREY[700], fontSize: UI.body, textAlign: 'center' },
  statusAction: { marginTop: UI.space, alignSelf: 'stretch' },
  overlay: { flex: 1, backgroundColor: UI.backdrop },
  dialogScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: UI.margin },
  dialog: { ...dialogStyle, alignItems: 'center', borderRadius: 12, gap: 10 },
  dialogBody: { color: GREY[700], fontSize: UI.title, lineHeight: 24, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: 10 },
});
