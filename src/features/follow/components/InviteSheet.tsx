import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { BottomSheetPanel } from '~/shared/components/ui/BottomSheetPanel';
import { dialogTitleStyle, GREY, RED, UI } from '~/shared/styles';
import { followApi, type Invitation } from '../api/followApi';
import { forgetInvite } from '../services/friendInvite';
import { invalidateFriends } from '../queries/followQueries';
import { RunnerAvatar } from './FollowControls';

type InviteState =
  | { type: 'loading' | 'self' | 'unavailable' | 'error' }
  | { type: 'ready'; invitation: Invitation };

function toFailure(error: unknown): InviteState {
  const code = isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined;
  if (code === 'CANNOT_FOLLOW_SELF') return { type: 'self' };
  return { type: code === 'INVITATION_UNAVAILABLE' ? 'unavailable' : 'error' };
}

export function InviteSheet({
  session,
  source,
  onClose,
  onAccepted,
}: {
  session: SessionSnapshot;
  source: string | Invitation;
  onClose: (paused?: boolean) => void;
  onAccepted: (nickname: string) => void;
}) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const [state, setState] = useState<InviteState>(
    typeof source === 'string' ? { type: 'loading' } : { type: 'ready', invitation: source },
  );
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'accept' | 'dismiss' | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const userId = session.userId;
    if (typeof source !== 'string' || userId === null) return;
    const controller = new AbortController();
    const open = async () => {
      let next: InviteState;
      try {
        const invitation = await followApi.openInvitation(session, source, controller.signal);
        next = { type: 'ready', invitation };
      } catch (error) {
        next = toFailure(error);
      }
      if (controller.signal.aborted || !isSessionCurrent(session)) return;
      // Once the server owns the receipt, a restart must restore it without reopening a dismissed link.
      if (next.type !== 'error') {
        try {
          await forgetInvite(source, userId);
        } catch {
          next = { type: 'error' };
        }
      }
      if (!controller.signal.aborted && isSessionCurrent(session)) setState(next);
    };
    void open();
    return () => controller.abort();
  }, [session, source, attempt]);

  const retry = () => {
    setState({ type: 'loading' });
    setAttempt((value) => value + 1);
  };

  const finish = async (action: 'accept' | 'dismiss') => {
    if (state.type !== 'ready' || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailed(null);
    const isCurrent = () => mounted.current && isSessionCurrent(session);
    try {
      if (action === 'accept') {
        await followApi.acceptInvitation(session, state.invitation.id);
        await invalidateFriends(client, session);
        if (isCurrent()) onAccepted(state.invitation.inviter.nickname);
      } else {
        await followApi.dismissInvitation(session, state.invitation.id);
        if (isCurrent()) onClose();
      }
    } catch (error) {
      if (!isCurrent()) return;
      const failure = toFailure(error);
      if (failure.type === 'unavailable') setState(failure);
      else setFailed(action);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const close = () => {
    if (inFlight.current) return;
    if (state.type === 'ready') {
      if (failed === 'dismiss') onClose(true);
      else void finish('dismiss');
    } else {
      onClose(state.type === 'error' || state.type === 'loading');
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
          disabled={busy}
        />
        <BottomSheetPanel
          minHeight={250}
          bottomInset={bottom}
          padded
          centered
          spaciousHandle={state.type === 'ready'}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          {state.type === 'loading' && (
            <ActivityIndicator style={styles.loading} color={UI.accent} />
          )}
          {message && (
            <Text
              style={[dialogTitleStyle, styles.unavailable]}
              accessibilityRole="alert"
              lineBreakStrategyIOS="hangul-word"
              textBreakStrategy="balanced"
            >
              {message}
            </Text>
          )}
          {state.type === 'ready' && (
            <>
              <RunnerAvatar runner={state.invitation.inviter} size={84} />
              <View style={styles.copy}>
                <Text style={dialogTitleStyle} accessibilityRole="header">
                  {t('{{name}}님과 친구가 될까요?', {
                    name: state.invitation.inviter.nickname,
                  })}
                </Text>
                <Text style={styles.detail}>{t('수락하면 서로 팔로우해요.')}</Text>
              </View>
              {failed && (
                <Text style={styles.error} accessibilityRole="alert">
                  {failed === 'accept'
                    ? t('수락하지 못했어요. 다시 시도해 주세요.')
                    : t('초대를 닫지 못했어요. 다시 시도해 주세요.')}
                </Text>
              )}
            </>
          )}
          {state.type !== 'loading' && (
            <View style={styles.actions}>
              {state.type === 'ready' ? (
                <ActionButton
                  label={t(busy ? '처리 중...' : '수락')}
                  onPress={() => void finish('accept')}
                  busy={busy}
                />
              ) : (
                <ActionButton
                  label={t(state.type === 'error' ? '다시 시도' : '확인')}
                  onPress={state.type === 'error' ? retry : close}
                />
              )}
              {(state.type === 'ready' || state.type === 'error') && (
                <ActionButton
                  variant="muted"
                  label={t(failed === 'dismiss' ? '다시 시도' : '나중에')}
                  onPress={failed === 'dismiss' ? () => void finish('dismiss') : close}
                  disabled={busy}
                />
              )}
            </View>
          )}
        </BottomSheetPanel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: UI.backdrop },
  loading: { flex: 1 },
  unavailable: { marginVertical: 'auto', paddingVertical: UI.gap },
  copy: { alignItems: 'center', gap: 5, marginTop: UI.gap },
  detail: {
    color: GREY[700],
    fontSize: UI.body,
    lineHeight: 22,
    textAlign: 'center',
  },
  error: {
    color: RED.DEFAULT,
    fontSize: UI.body,
    textAlign: 'center',
    marginTop: UI.space,
  },
  actions: { alignSelf: 'stretch', marginTop: UI.margin, gap: UI.space },
});
