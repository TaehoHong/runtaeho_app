import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, RED } from '~/shared/styles';
import { followApi } from '../api/followApi';
import type { RunnerLookup } from '../models/Follow';
import { invalidateFriends } from '../queries/followQueries';
import { FollowAction, RunnerAvatar } from './FollowControls';

type InviteState =
  { type: 'loading' | 'self' | 'unavailable' | 'error' } | { type: 'ready'; inviter: RunnerLookup };

function toFailure(error: unknown): InviteState {
  const code = isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined;
  if (code === 'CANNOT_FOLLOW_SELF') return { type: 'self' };
  return { type: code === 'FRIEND_CODE_NOT_FOUND' ? 'unavailable' : 'error' };
}

export function InviteSheet({
  session,
  code,
  onClose,
  onAccepted,
}: {
  session: SessionSnapshot;
  code: string;
  onClose: () => void;
  onAccepted: (nickname: string) => void;
}) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const [state, setState] = useState<InviteState>({ type: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [accepting, setAccepting] = useState(false);
  const [acceptFailed, setAcceptFailed] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    followApi.lookup(session, code, controller.signal).then(
      (inviter) => {
        if (!controller.signal.aborted) setState({ type: 'ready', inviter });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState(toFailure(error));
      },
    );
    return () => controller.abort();
  }, [session, code, attempt]);

  const retry = () => {
    setState({ type: 'loading' });
    setAttempt((value) => value + 1);
  };

  const close = () => {
    if (!inFlight.current) onClose();
  };

  const accept = async () => {
    if (state.type !== 'ready' || inFlight.current) return;
    inFlight.current = true;
    setAccepting(true);
    setAcceptFailed(false);
    const isCurrent = () => mounted.current && isSessionCurrent(session);
    try {
      await followApi.acceptInvitation(session, code);
      await invalidateFriends(client, session);
      if (isCurrent()) onAccepted(state.inviter.nickname);
    } catch (error) {
      if (!isCurrent()) return;
      const failure = toFailure(error);
      if (failure.type === 'unavailable') setState(failure);
      else setAcceptFailed(true);
    } finally {
      inFlight.current = false;
      if (mounted.current) setAccepting(false);
    }
  };

  const message =
    state.type === 'self'
      ? t('내가 보낸 초대 링크예요.')
      : state.type === 'unavailable'
        ? t('더 이상 사용할 수 없는 초대예요.')
        : state.type === 'error'
          ? t('초대를 불러오지 못했어요. 연결 상태를 확인해 주세요.')
          : undefined;

  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
          disabled={accepting}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(bottom, 20) }]}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          <View style={styles.handle} />
          {state.type === 'loading' && (
            <ActivityIndicator style={styles.loading} color={PRIMARY[600]} />
          )}
          {message && (
            <Text style={styles.title} accessibilityRole="alert">
              {message}
            </Text>
          )}
          {state.type === 'ready' && (
            <>
              <RunnerAvatar runner={state.inviter} size={84} />
              <View style={styles.copy}>
                <Text style={styles.title} accessibilityRole="header">
                  {t('{{name}}님과 친구가 될까요?', { name: state.inviter.nickname })}
                </Text>
                <Text style={styles.detail}>{t('수락하면 서로 팔로우해요.')}</Text>
              </View>
              {acceptFailed && (
                <Text style={styles.error} accessibilityRole="alert">
                  {t('수락하지 못했어요. 다시 시도해 주세요.')}
                </Text>
              )}
            </>
          )}
          {state.type !== 'loading' && (
            <View style={styles.actions}>
              {state.type === 'ready' ? (
                <FollowAction
                  tone="primary"
                  label={t(accepting ? '처리 중...' : '수락')}
                  onPress={() => void accept()}
                  disabled={accepting}
                />
              ) : (
                <FollowAction
                  tone="primary"
                  label={t(state.type === 'error' ? '다시 시도' : '확인')}
                  onPress={state.type === 'error' ? retry : close}
                />
              )}
              {(state.type === 'ready' || state.type === 'error') && (
                <FollowAction
                  tone="muted"
                  label={t('나중에')}
                  onPress={close}
                  disabled={accepting}
                />
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    minHeight: 250,
    alignItems: 'center',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: GREY.WHITE,
    paddingTop: 10,
    paddingHorizontal: 20,
    gap: 20,
  },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: GREY[200] },
  loading: { flex: 1 },
  copy: { alignItems: 'center', gap: 6 },
  title: {
    color: GREY[900],
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  detail: { color: GREY[700], fontSize: 14, textAlign: 'center' },
  error: { color: RED.DEFAULT, fontSize: 14, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: 'auto', gap: 8 },
});
