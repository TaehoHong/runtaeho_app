import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Text, TextInput } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { GREY, RED, sheetHandleStyle, sheetStyle, UI } from '~/shared/styles';
import { followApi } from '../api/followApi';
import { RunnerAvatar } from '../components/FollowControls';
import type { RunnerLookup } from '../models/Follow';
import { invalidateFollowing } from '../queries/followQueries';
import { shareInvite } from '../services/friendInvite';

type LookupState =
  | { type: 'idle' | 'loading' | 'self' | 'notFound' | 'lookupError' }
  | { type: 'result'; runner: RunnerLookup };

function normalizeCode(value: string) {
  return value.replace(/\s/g, '').replace(/[a-z]/g, (letter) => letter.toUpperCase());
}

export function FindRunnerScreen({
  session,
  ownCode,
  onRetryCode,
  onClose,
  onFollowing,
}: {
  session: SessionSnapshot;
  ownCode: string | undefined;
  onRetryCode?: (() => void) | undefined;
  onClose: () => void;
  onFollowing: (nickname: string) => void;
}) {
  const t = useAppTranslation();
  const { bottom } = useSafeAreaInsets();
  const captureLifetime = useScreenLifetime();
  const client = useQueryClient();
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<LookupState>({ type: 'idle' });
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [pasteError, setPasteError] = useState<string>();
  const [sharing, setSharing] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const shareInFlight = useRef(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followError, setFollowError] = useState(false);
  const [avoidKeyboard, setAvoidKeyboard] = useState(Platform.OS !== 'android');
  const active = useRef(false);
  const revision = useRef(0);
  const search = useRef<AbortController | null>(null);
  const followInFlight = useRef(false);
  const copyInFlight = useRef(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Android's keyboardDidHide frame can still exclude system bars in a translucent modal.
    const show = Keyboard.addListener('keyboardDidShow', () => setAvoidKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setAvoidKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      search.current?.abort();
      clearTimeout(copyTimer.current);
    };
  }, []);

  const isValid = /^[A-Z0-9]{10}$/.test(code);
  const myCode = ownCode && normalizeCode(ownCode);

  const updateCode = (value: string) => {
    if (followInFlight.current) return;
    revision.current += 1;
    search.current?.abort();
    search.current = null;
    setCode(normalizeCode(value));
    setLookup({ type: 'idle' });
    setPasteError(undefined);
    setFollowError(false);
  };

  const currentAction = () => {
    const isFocused = captureLifetime();
    return () => active.current && isFocused() && isSessionCurrent(session);
  };

  const sendInvitation = async () => {
    const current = currentAction();
    if (!current() || shareInFlight.current) return;
    shareInFlight.current = true;
    setSharing(true);
    setShareFailed(false);
    try {
      const { token } = await followApi.issueInvitation(session);
      if (current()) await shareInvite(token);
    } catch {
      if (current()) setShareFailed(true);
    } finally {
      shareInFlight.current = false;
      if (active.current) setSharing(false);
    }
  };

  const paste = async () => {
    const current = currentAction();
    if (!current() || followInFlight.current) return;
    const started = ++revision.current;
    try {
      const value = await Clipboard.getStringAsync();
      if (!current() || started !== revision.current || followInFlight.current) return;
      if (!normalizeCode(value)) {
        setPasteError('붙여넣을 코드가 없어요.');
        return;
      }
      updateCode(value);
    } catch {
      if (current() && started === revision.current) setPasteError('코드를 붙여넣지 못했어요.');
    }
  };

  const copy = async () => {
    if (!myCode || copyInFlight.current) return;
    const current = currentAction();
    if (!current()) return;
    copyInFlight.current = true;
    clearTimeout(copyTimer.current);
    try {
      if (!(await Clipboard.setStringAsync(myCode))) throw new Error('Clipboard write failed');
      if (!current()) return;
      setCopyState('copied');
      copyTimer.current = setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      if (current()) setCopyState('failed');
    } finally {
      copyInFlight.current = false;
    }
  };

  const find = async () => {
    const current = currentAction();
    if (!isValid || search.current || followInFlight.current || !current()) return;
    revision.current += 1;
    setPasteError(undefined);
    setFollowError(false);
    Keyboard.dismiss();
    const controller = new AbortController();
    search.current = controller;
    setLookup({ type: 'loading' });
    try {
      const runner = await followApi.lookup(session, code, controller.signal);
      if (current() && !controller.signal.aborted) setLookup({ type: 'result', runner });
    } catch (error) {
      if (!current() || controller.signal.aborted) return;
      const response = isAxiosError<{ code?: string }>(error) ? error.response : undefined;
      if (
        response?.status === 400 &&
        (response.data?.code === 'CANNOT_FOLLOW_SELF' || code === myCode)
      ) {
        setLookup({ type: 'self' });
      } else if (response?.status === 404 && response.data?.code === 'FRIEND_CODE_NOT_FOUND') {
        setLookup({ type: 'notFound' });
      } else {
        setLookup({ type: 'lookupError' });
      }
    } finally {
      if (search.current === controller) search.current = null;
    }
  };

  const follow = async () => {
    const current = currentAction();
    if (!current() || followInFlight.current || lookup.type !== 'result' || lookup.runner.following)
      return;
    followInFlight.current = true;
    revision.current += 1;
    setIsFollowing(true);
    setFollowError(false);
    try {
      await followApi.follow(session, code);
      await invalidateFollowing(client, session);
      if (current()) onFollowing(lookup.runner.nickname);
    } catch {
      if (current()) setFollowError(true);
    } finally {
      followInFlight.current = false;
      if (current()) setIsFollowing(false);
    }
  };

  const close = () => {
    if (followInFlight.current) return;
    active.current = false;
    revision.current += 1;
    search.current?.abort();
    onClose();
  };

  const lookupError =
    lookup.type === 'self'
      ? t('내 코드는 팔로우할 수 없어요.')
      : lookup.type === 'notFound'
        ? t('일치하는 친구 코드가 없어요.')
        : lookup.type === 'lookupError'
          ? t('검색하지 못했어요. 연결 상태를 확인해 주세요.')
          : undefined;

  return (
    <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding" enabled={avoidKeyboard}>
        <Pressable
          style={styles.backdrop}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('닫기')}
          disabled={isFollowing}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(bottom, UI.margin) + UI.space }]}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          <View style={sheetHandleStyle} />
          <Text style={styles.title} accessibilityRole="header">
            {t('친구 찾기')}
          </Text>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
            bounces={false}
          >
            <ActionButton
              variant={isValid ? 'text' : 'primary'}
              label={t('초대 링크 보내기')}
              onPress={() => void sendInvitation()}
              busy={sharing}
            />
            {shareFailed && (
              <Text style={styles.message} accessibilityRole="alert">
                {t('초대 링크를 보내지 못했어요. 다시 시도해 주세요.')}
              </Text>
            )}
            <View
              style={[
                styles.field,
                lookupError && lookup.type !== 'lookupError' && styles.invalidField,
              ]}
            >
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={updateCode}
                placeholder={t('친구 코드 10자리')}
                accessibilityLabel={t('친구 코드 10자리')}
                placeholderTextColor={GREY[600]}
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                editable={!isFollowing}
                returnKeyType="search"
                onSubmitEditing={() => void find()}
              />
              <ActionButton
                variant="text"
                label={t('붙여넣기')}
                onPress={() => void paste()}
                disabled={isFollowing}
              />
            </View>
            {pasteError && (
              <Text style={styles.message} accessibilityRole="alert">
                {t(pasteError)}
              </Text>
            )}
            {lookup.type === 'idle' && isValid && (
              <ActionButton label={t('찾기')} onPress={() => void find()} />
            )}
            {lookup.type === 'loading' && <ActivityIndicator color={UI.accent} />}
            {lookupError && (
              <Text style={styles.message} accessibilityRole="alert">
                {lookupError}
              </Text>
            )}
            {lookup.type === 'lookupError' && (
              <ActionButton label={t('다시 시도')} onPress={() => void find()} />
            )}
            {lookup.type === 'result' && (
              <View style={styles.result}>
                <View style={styles.runner}>
                  <RunnerAvatar runner={lookup.runner} />
                  <Text style={styles.nickname}>{lookup.runner.nickname}</Text>
                  {lookup.runner.following ? (
                    <Text style={styles.caption}>{t('팔로잉 중')}</Text>
                  ) : (
                    <View style={styles.followAction}>
                      <ActionButton
                        label={t(isFollowing ? '처리 중...' : '팔로우')}
                        onPress={() => void follow()}
                        busy={isFollowing}
                      />
                    </View>
                  )}
                </View>
                {followError && (
                  <Text style={styles.message} accessibilityRole="alert">
                    {t('팔로우하지 못했어요. 다시 시도해 주세요.')}
                  </Text>
                )}
              </View>
            )}
            <View style={styles.codeRow}>
              <Text style={styles.codeLabel}>{t('내 코드')}</Text>
              {onRetryCode ? (
                <ActionButton variant="text" label={t('다시 시도')} onPress={onRetryCode} />
              ) : myCode ? (
                <>
                  <Text style={styles.myCode}>{`${myCode.slice(0, 5)} ${myCode.slice(5)}`}</Text>
                  <ActionButton
                    variant="text"
                    label={t(
                      copyState === 'copied'
                        ? '복사 완료'
                        : copyState === 'failed'
                          ? '복사 다시 시도'
                          : '복사',
                    )}
                    onPress={() => void copy()}
                  />
                </>
              ) : (
                <ActivityIndicator color={UI.accent} />
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: UI.backdrop },
  sheet: { ...sheetStyle, maxHeight: '88%', minHeight: 250 },
  content: { paddingHorizontal: UI.margin, gap: UI.gap },
  title: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: GREY[900],
    marginHorizontal: UI.margin,
    marginBottom: 13,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: GREY[200],
    borderWidth: 1,
    borderRadius: UI.radius,
    paddingHorizontal: UI.padding - 1,
    gap: UI.space,
  },
  invalidField: { borderColor: RED.DEFAULT },
  input: {
    flex: 1,
    minHeight: UI.height - 2,
    fontSize: UI.body,
    color: GREY[900],
    paddingVertical: UI.space,
  },
  codeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: UI.space,
    minHeight: 44,
  },
  codeLabel: { minWidth: 45, color: GREY[700], fontSize: UI.label },
  caption: { color: GREY[700], fontSize: UI.body },
  myCode: { flexGrow: 1, color: GREY[900], fontSize: UI.body, fontWeight: '700' },
  message: { color: RED.DEFAULT, fontSize: UI.body, lineHeight: 20 },
  result: { gap: UI.space },
  runner: { flexDirection: 'row', alignItems: 'center', gap: UI.space },
  nickname: { flex: 1, color: GREY[900], fontSize: UI.body, fontWeight: '700' },
  followAction: { minWidth: 80 },
});
