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
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { cardStyle, GREY, headerTitleStyle, RED, UI } from '~/shared/styles';
import { useUserStore } from '~/stores/user/userStore';
import { isMcpPairingCode, type McpConnection } from '../api/mcpConnectionApi';
import { useMcpConsent } from '../hooks/useMcpConsent';
import { useMcpConnections } from '../queries/useMcpConnections';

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
          style={styles.iconButton}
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
        <View style={styles.iconButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ConsentPanel
          consent={consent}
          allowManualEntry={allowManualEntry}
          onApproved={management.refresh}
        />
        {canManage && consent.state.kind !== 'preview' && (
          <View style={styles.card}>
            <View style={styles.connection}>
              <Text accessibilityRole="header" style={[styles.title, styles.connectionName]}>
                {t('연결된 AI 서비스')}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('연결 목록 새로고침')}
                accessibilityState={{ busy: management.query.isFetching }}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                onPress={management.refresh}
              >
                <Ionicons name="refresh" size={22} color={GREY[700]} />
              </Pressable>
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
                <ActionButton
                  variant="neutral"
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
        {allowManualEntry && (
          <ActionButton
            variant="neutral"
            label={t('다른 코드 입력')}
            onPress={() => updateCode('')}
          />
        )}
      </View>
    );
  }

  if (state.kind === 'preview') {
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
        {state.issue && (
          <Text accessibilityRole="alert" style={styles.error}>
            {t('선택을 저장하지 못했어요. 다시 시도해 주세요.')}
          </Text>
        )}
        <ActionButton
          label={t('연결 허용')}
          disabled={busy}
          onPress={() => void decide('approve', onApproved)}
        />
        <ActionButton
          variant="neutral"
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
      <ActionButton
        label={t('요청 확인')}
        disabled={!canPreview}
        busy={busy}
        onPress={() => void preview()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.background },
  header: {
    minHeight: UI.headerHeight,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: UI.background,
  },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...headerTitleStyle, flexShrink: 1 },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: UI.margin,
    paddingVertical: UI.gap,
    gap: UI.gap,
  },
  card: { ...cardStyle, gap: 12 },
  title: { fontSize: UI.title, fontWeight: '600', color: GREY[900] },
  body: { fontSize: UI.body, lineHeight: 22, color: GREY[700] },
  code: { fontSize: 26, letterSpacing: 3, fontWeight: '700', color: GREY[900] },
  input: {
    minHeight: UI.height,
    borderRadius: UI.radius,
    borderWidth: 1,
    borderColor: GREY[300],
    paddingHorizontal: 12,
    color: GREY[900],
    fontSize: 18,
    letterSpacing: 2,
  },
  error: { fontSize: UI.body, lineHeight: 22, color: RED.DEFAULT },
  connection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: UI.space },
  connectionName: { flex: 1, minWidth: 104, fontSize: UI.title, color: GREY[900] },
  pressed: { opacity: 0.7 },
});
