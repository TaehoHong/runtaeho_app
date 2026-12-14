import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text, TextInput } from '~/shared/components/typography';
import { GREY, PRIMARY, RED } from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { isMcpPairingCode, type McpConnection, type McpSource } from '../api/mcpConnectionApi';
import { useMcpConsent } from '../hooks/useMcpConsent';
import { useMcpConnections } from '../queries/useMcpConnections';

const sourceLabels: Record<McpSource, string> = {
  LIVE: '앱 러닝',
  HEALTH: '건강 앱 (HealthKit · Health Connect)',
  GARMIN: 'Garmin Connect',
  APPLE_WATCH: 'Apple Watch',
  WEAR_OS: 'Wear OS',
};

const previewIssues = {
  expired: '연결 시간이 만료됐어요. PC에서 새 코드를 받아 주세요.',
  'preview-failed': '요청을 확인하지 못했어요. PC 코드가 맞는지 확인해 주세요.',
  'rate-limited': '연결 코드를 너무 많이 확인했어요. 5분 뒤에 다시 시도해 주세요.',
} as const;

const qrPreviewIssues = {
  ...previewIssues,
  expired: '연결 시간이 만료됐어요. PC에서 새 QR을 스캔해 주세요.',
  'preview-failed': '요청을 확인하지 못했어요. PC에 표시된 QR을 다시 스캔해 주세요.',
} as const;

interface ConnectionEntry {
  initialCode: string;
  allowManualEntry: boolean;
}

export function McpConnectionScreen({ initialCode, allowManualEntry }: ConnectionEntry) {
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id);
  const sessionKey = `${generation}:${userId}`;
  const [handoff, setHandoff] = useState({ code: initialCode, sessionKey });
  if (handoff.code !== initialCode) setHandoff({ code: initialCode, sessionKey });
  if (userId == null) return null;
  const code = handoff.sessionKey === sessionKey ? initialCode : '';
  if (!allowManualEntry && !code) return <Redirect href="/user/settings" />;
  return (
    <McpConnectionContent
      key={`${sessionKey}:${code}`}
      generation={generation}
      userId={userId}
      initialCode={code}
      allowManualEntry={allowManualEntry}
    />
  );
}

function McpConnectionContent({
  generation,
  userId,
  initialCode,
  allowManualEntry,
}: SessionSnapshot & ConnectionEntry) {
  const [snapshot] = useState({ generation, userId });
  const t = useAppTranslation();
  const router = useRouter();
  const consent = useMcpConsent(snapshot, initialCode);
  const canManage = allowManualEntry || consent.state.kind !== 'entry';
  const management = useMcpConnections(snapshot, canManage);

  function confirmDisconnect(connection: McpConnection) {
    if (management.isRevoking || !isSessionCurrent(snapshot)) return;
    Alert.alert(
      t('연결 해제 확인'),
      t('{{service}}에서 더 이상 내 러닝 기록을 읽을 수 없어요.', {
        service: connection.clientName,
      }),
      [
        { text: t('취소'), style: 'cancel' },
        {
          text: t('연결 해제'),
          style: 'destructive',
          onPress: () => void management.revoke(connection.clientId),
        },
      ],
    );
  }

  return (
    <TopScreenSafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
          style={styles.back}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/user/settings');
          }}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          {t('AI 서비스 연결')}
        </Text>
        <View style={styles.back} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ConsentPanel
          consent={consent}
          allowManualEntry={allowManualEntry}
          onApproved={management.refresh}
        />
        {canManage && (
          <View style={styles.card}>
            <View style={styles.connection}>
              <Text accessibilityRole="header" style={[styles.title, styles.connectionName]}>
                {t('연결된 AI 서비스')}
              </Text>
              <Action label={t('연결 목록 새로고침')} onPress={management.refresh} />
            </View>
            {management.query.isPending && (
              <ActivityIndicator
                accessibilityLabel={t('연결 상태 불러오는 중')}
                color={GREY[700]}
              />
            )}
            {management.query.isError && (
              <>
                <Text accessibilityRole="alert" style={styles.error}>
                  {t('연결 상태를 불러오지 못했어요.')}
                </Text>
              </>
            )}
            {management.query.isSuccess && management.query.data.length === 0 && (
              <Text style={styles.body}>{t('연결된 AI 서비스가 없어요.')}</Text>
            )}
            {management.query.data?.map((connection) => (
              <View key={connection.clientId} style={styles.connection}>
                <Text style={styles.connectionName}>{connection.clientName}</Text>
                <Action
                  label={t('연결 해제')}
                  accessibilityLabel={t('{{service}} 연결 해제', {
                    service: connection.clientName,
                  })}
                  disabled={management.isRevoking}
                  onPress={() => confirmDisconnect(connection)}
                />
              </View>
            ))}
            {management.hasRevokeError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {t('연결 해제 상태를 확인하지 못했어요. 다시 시도해 주세요.')}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </TopScreenSafeAreaView>
  );
}

function ConsentPanel({
  consent,
  allowManualEntry,
  onApproved,
}: {
  consent: ReturnType<typeof useMcpConsent>;
  allowManualEntry: boolean;
  onApproved: () => void;
}) {
  const t = useAppTranslation();
  const { code, state, busy, updateCode, preview, decide } = consent;
  if (state.kind === 'done') {
    return (
      <View style={styles.card} accessibilityLiveRegion="polite">
        <Text style={styles.title}>
          {t(state.decision === 'approve' ? '연결을 승인했어요.' : '연결을 거절했어요.')}
        </Text>
        <Text style={styles.body}>
          {t('요청을 시작한 PC 브라우저로 돌아가 연결 결과를 확인해 주세요.')}
        </Text>
        {allowManualEntry && <Action label={t('다른 코드 입력')} onPress={() => updateCode('')} />}
      </View>
    );
  }

  if (state.kind === 'preview') {
    const scope = state.data.sources.map((source) => t(sourceLabels[source])).join(', ');
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>
          {state.data.clientName}
        </Text>
        <Text style={styles.body}>{t('PC에 표시된 코드와 일치하는지 확인해 주세요.')}</Text>
        <Text style={styles.code}>{state.data.userCode}</Text>
        <Text style={styles.body}>{t('러닝 기록 요약, 구간, 비교, 추세를 읽을 수 있어요.')}</Text>
        <Text style={styles.body}>
          {t('시작 시각, 거리, 운동 시간, 페이스, 심박수, 케이던스, 연결 신발 ID가 포함돼요.')}
        </Text>
        <Text style={styles.body}>{t('읽을 수 있는 기록 출처')}</Text>
        <Text style={styles.body}>{scope || t('허용된 기록 출처가 없어요.')}</Text>
        <Text style={styles.warning}>
          {t(
            '내가 직접 시작한 요청만 승인하세요. 받은 코드나 QR로 다른 사람의 요청을 승인하지 마세요.',
          )}
        </Text>
        {state.issue && (
          <Text accessibilityRole="alert" style={styles.error}>
            {t('선택을 저장하지 못했어요. 다시 시도해 주세요.')}
          </Text>
        )}
        <Action
          primary
          label={t('연결 허용')}
          disabled={busy}
          onPress={() => void decide('approve', onApproved)}
        />
        <Action
          label={t('연결 거절')}
          disabled={busy}
          onPress={() => void decide('deny', onApproved)}
        />
      </View>
    );
  }

  const canPreview =
    isMcpPairingCode(code) && !busy && (allowManualEntry || state.issue !== 'expired');
  const issues = allowManualEntry ? previewIssues : qrPreviewIssues;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('PC 연결 코드')}
      </Text>
      <Text style={styles.body}>
        {t(
          allowManualEntry
            ? 'PC에 표시된 QR을 휴대폰 카메라로 찍거나 8자리 숫자 코드를 입력해 주세요.'
            : 'PC의 QR에서 받은 연결 요청을 확인해 주세요.',
        )}
      </Text>
      {allowManualEntry && (
        <TextInput
          accessibilityLabel={t('8자리 연결 코드')}
          value={code}
          onChangeText={updateCode}
          keyboardType="number-pad"
          maxLength={8}
          editable={!busy}
          onSubmitEditing={() => {
            if (canPreview) void preview();
          }}
          style={styles.input}
        />
      )}
      {state.issue && (
        <Text accessibilityRole="alert" style={styles.error}>
          {t(issues[state.issue])}
        </Text>
      )}
      <Action
        primary
        label={t('요청 확인')}
        disabled={!canPreview}
        onPress={() => void preview()}
      />
    </View>
  );
}

function Action({
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  primary = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary && styles.primary,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: GREY[100] },
  header: {
    minHeight: 56,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: GREY.WHITE,
  },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flexShrink: 1, fontSize: 16, fontWeight: '600', color: GREY[900] },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 20, gap: 16 },
  card: { backgroundColor: GREY.WHITE, borderRadius: 12, padding: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '600', color: GREY[900] },
  body: { fontSize: 14, lineHeight: 22, color: GREY[700] },
  code: { fontSize: 26, letterSpacing: 3, fontWeight: '700', color: GREY[900] },
  input: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: GREY[300],
    paddingHorizontal: 12,
    color: GREY[900],
    fontSize: 18,
    letterSpacing: 2,
  },
  warning: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: GREY[50],
    fontSize: 14,
    lineHeight: 22,
    color: GREY[800],
  },
  error: { fontSize: 14, lineHeight: 22, color: RED.DEFAULT },
  connection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  connectionName: { flex: 1, minWidth: 104, fontSize: 16, color: GREY[900] },
  action: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: GREY[100],
  },
  actionText: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: GREY[900] },
  primary: { backgroundColor: PRIMARY[500] },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
});
