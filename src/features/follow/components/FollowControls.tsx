import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { listAvatarStyle } from '~/features/character/components/listAvatarStyle';
import { useAvatarThumbnail } from '~/features/character/skia/useAvatarThumbnail';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';
import type { RunnerSummary } from '../models/Follow';

type ActionTone = 'text' | 'muted' | 'quiet' | 'primary' | 'neutral';

export function FollowAction({
  label,
  onPress,
  disabled,
  tone = 'text',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: ActionTone;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        styles[tone],
        (pressed || disabled) && styles.inactive,
      ]}
    >
      <Text
        style={[
          styles.actionText,
          (tone === 'primary' || tone === 'neutral') && styles.ink,
          tone === 'muted' && styles.mutedText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function FollowTabs<T extends string>({
  tabs,
  selected,
  onSelect,
}: {
  tabs: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map(({ value, label }) => (
        <Pressable
          key={value}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === value }}
          onPress={() => onSelect(value)}
          style={styles.tab}
        >
          <Text style={[styles.tabLabel, selected === value && styles.tabLabelSelected]}>
            {label}
          </Text>
          {selected === value && <View style={styles.underline} />}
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
      <Text style={styles.statusTitle} accessibilityRole={announce ? 'alert' : undefined}>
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
            <Text accessibilityRole="header" style={styles.statusTitle}>
              {title}
            </Text>
            <Text style={styles.detail}>{message}</Text>
            {error && (
              <Text accessibilityRole="alert" style={styles.detail}>
                {error}
              </Text>
            )}
            <View style={styles.actions}>
              <View style={styles.dialogAction}>
                <FollowAction tone="neutral" label={t('취소')} disabled={busy} onPress={onCancel} />
              </View>
              <View style={styles.dialogAction}>
                <FollowAction
                  tone="primary"
                  label={busy ? t('처리 중...') : action}
                  disabled={busy}
                  onPress={onConfirm}
                />
              </View>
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
    backgroundColor: GREY.WHITE,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GREY[100],
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  tabLabel: { color: GREY[600], fontSize: 16, textAlign: 'center' },
  tabLabelSelected: { color: GREY[900], fontWeight: '700' },
  underline: {
    position: 'absolute',
    bottom: 0,
    width: 76,
    height: 3,
    backgroundColor: PRIMARY[700],
  },
  action: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: PRIMARY[950], fontSize: 14, fontWeight: '700', textAlign: 'center' },
  text: { paddingHorizontal: 0 },
  muted: { paddingHorizontal: 0 },
  quiet: { backgroundColor: PRIMARY[50], minWidth: 116 },
  primary: { backgroundColor: PRIMARY[600] },
  neutral: { backgroundColor: GREY[100] },
  ink: { color: GREY[900] },
  mutedText: { color: GREY[700], fontWeight: '400' },
  inactive: { opacity: 0.55 },
  avatar: { backgroundColor: GREY[100], overflow: 'hidden' },
  status: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 12,
  },
  statusTitle: { color: GREY[900], fontSize: 18, fontWeight: '700', textAlign: 'center' },
  detail: { color: GREY[700], fontSize: 14, textAlign: 'center' },
  statusAction: { marginTop: 12 },
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  dialogScroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  dialog: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 12,
    backgroundColor: GREY.WHITE,
    gap: 14,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignSelf: 'stretch', marginTop: 10 },
  dialogAction: { flexGrow: 1, flexBasis: 110 },
});
