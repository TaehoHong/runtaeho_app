import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useState, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { isSessionCurrent, type SessionSnapshot } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '~/shared/components/typography';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { GREY, PRIMARY } from '~/shared/styles';
import { followApi } from '../api/followApi';
import {
  FollowAction,
  FollowConfirmation,
  FollowStatus,
  FollowTabs,
  RunnerAvatar,
} from '../components/FollowControls';
import { InviteSheet } from '../components/InviteSheet';
import type { FollowList, RunnerSummary } from '../models/Follow';
import { invalidateFollowing, useFollowSession, useFriends } from '../queries/followQueries';
import { useInvitationStore } from '../stores/invitationStore';
import { FindRunnerScreen } from './FindRunnerScreen';

export function FriendsScreen() {
  const session = useFollowSession();
  return <FriendsContent key={`${session.userId}:${session.generation}`} session={session} />;
}

function FriendsContent({ session }: { session: SessionSnapshot }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; search?: string; invite?: string }>();
  const t = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const client = useQueryClient();
  const [tab, setTab] = useState<FollowList>(
    params.tab === 'followers' ? 'followers' : 'following',
  );
  const [finding, setFinding] = useState(params.search === '1');
  const focused = useIsFocused();
  const current = useInvitationStore((state) => state.current);
  const invite =
    focused &&
    current &&
    current.session.userId === session.userId &&
    current.session.generation === session.generation
      ? current.source
      : null;
  const finishInvite = (paused = false) => {
    if (useInvitationStore.getState().current !== current) return;
    useInvitationStore.setState({ current: null, paused });
    if (params.invite) router.setParams({ invite: undefined });
  };
  const [target, setTarget] = useState<RunnerSummary | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'follow' | 'unfollow' | 'invite';
    nickname: string;
  }>();
  const removingRef = useRef(false);
  const { profile, list, followingCount, followerCount } = useFriends(session, tab);
  const following = tab === 'following';

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(undefined), 2400);
    return () => clearTimeout(timeout);
  }, [notice]);

  const dismiss = () => {
    if (removingRef.current) return;
    setTarget(null);
    setRemoveError(false);
  };

  const unfollow = async () => {
    if (!target || removingRef.current) return;
    const isFocused = captureLifetime();
    const isCurrent = () => isFocused() && isSessionCurrent(session);
    if (!isCurrent()) return;
    removingRef.current = true;
    setRemoving(true);
    setRemoveError(false);
    try {
      await followApi.unfollow(session, target.id);
      await invalidateFollowing(client, session, target.id);
      if (isCurrent()) {
        setNotice({ type: 'unfollow', nickname: target.nickname });
        setTarget(null);
      }
    } catch {
      if (isCurrent()) setRemoveError(true);
    } finally {
      removingRef.current = false;
      if (isSessionCurrent(session)) setRemoving(false);
    }
  };

  const refresh = () => {
    void profile.refetch();
    void list.refetch();
  };
  const hasListError = list.isError || list.isPaused;
  const firstFollowing = following && !hasListError && list.data?.length === 0;
  const countLabel = (label: string, count?: number) =>
    count === undefined ? label : `${label} ${count}`;
  const rows = list.data ?? [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerSide}>
          <Pressable
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel={t('뒤로 가기')}
            onPress={() => router.back()}
          >
            <Ionicons name="chevron-back" size={24} color={GREY[900]} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {t('친구')}
        </Text>
        <View style={[styles.headerSide, styles.headerAction]}>
          {!firstFollowing && (
            <FollowAction label={t('친구 찾기')} onPress={() => setFinding(true)} />
          )}
        </View>
      </View>
      <FollowTabs
        tabs={[
          {
            value: 'following',
            label: countLabel(t('팔로잉'), followingCount),
          },
          {
            value: 'followers',
            label: countLabel(t('팔로워'), followerCount),
          },
        ]}
        selected={tab}
        onSelect={setTab}
      />
      <FlatList
        key={tab}
        data={rows}
        keyExtractor={(runner) => String(runner.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={list.isFetching && list.data !== undefined}
            onRefresh={refresh}
          />
        }
        ListHeaderComponent={
          rows.length > 0 && hasListError ? (
            <FollowStatus title={t('목록을 불러오지 못했어요')} announce>
              <FollowAction tone="quiet" label={t('다시 시도')} onPress={refresh} />
            </FollowStatus>
          ) : null
        }
        ListEmptyComponent={
          hasListError ? (
            <FollowStatus
              title={t('목록을 불러오지 못했어요')}
              detail={t('연결 상태를 확인하고 다시 시도해 주세요.')}
              announce
            >
              <FollowAction tone="quiet" label={t('다시 시도')} onPress={refresh} />
            </FollowStatus>
          ) : list.isPending ? (
            <ActivityIndicator style={styles.loading} color={PRIMARY[600]} />
          ) : following ? (
            <FollowStatus title={t('아직 팔로우한 친구가 없어요')}>
              <FollowAction tone="quiet" label={t('친구 찾기')} onPress={() => setFinding(true)} />
            </FollowStatus>
          ) : (
            <FollowStatus title={t('아직 팔로워가 없어요')} />
          )
        }
        renderItem={({ item }) => (
          <View style={styles.runner}>
            <RunnerAvatar runner={item} />
            <Text style={styles.nickname}>{item.nickname}</Text>
            {following && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('{{name}}님 팔로우 해제', { name: item.nickname })}
                hitSlop={{ left: 4, right: 4 }}
                style={styles.followingAction}
                onPress={() => {
                  setNotice(undefined);
                  setTarget(item);
                }}
              >
                <Text style={styles.followingLabel}>{t('팔로잉')}</Text>
              </Pressable>
            )}
          </View>
        )}
      />
      {notice && (
        <Text style={styles.notice} accessibilityLiveRegion="polite" accessibilityRole="alert">
          {t(
            notice.type === 'follow'
              ? '{{name}}님을 팔로우했어요.'
              : notice.type === 'invite'
                ? '{{name}}님과 친구가 됐어요.'
                : '{{name}}님을 팔로우 해제했어요.',
            { name: notice.nickname },
          )}
        </Text>
      )}
      {target && (
        <FollowConfirmation
          title={t('{{name}}님을 팔로우 해제할까요?', { name: target.nickname })}
          message={t('다시 팔로우하려면 친구 코드가 필요해요.')}
          action={t('팔로우 해제')}
          busy={removing}
          error={removeError ? t('팔로우를 해제하지 못했어요. 다시 시도해 주세요.') : undefined}
          onCancel={dismiss}
          onConfirm={() => void unfollow()}
        >
          <RunnerAvatar runner={target} size={58} />
        </FollowConfirmation>
      )}
      {invite && (
        <InviteSheet
          key={typeof invite === 'string' ? invite : invite.id}
          session={session}
          source={invite}
          onClose={finishInvite}
          onAccepted={(nickname) => {
            setNotice({ type: 'invite', nickname });
            setTab('following');
            finishInvite();
          }}
        />
      )}
      {finding && !invite && (
        <FindRunnerScreen
          session={session}
          ownCode={profile.data?.code}
          onRetryCode={
            profile.isError || profile.isPaused ? () => void profile.refetch() : undefined
          }
          onClose={() => setFinding(false)}
          onFollowing={(nickname) => {
            setNotice({ type: 'follow', nickname });
            setTab('following');
            setFinding(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: GREY.WHITE },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    gap: 8,
  },
  headerSide: { flex: 1, justifyContent: 'center' },
  headerAction: { alignItems: 'flex-end' },
  back: { minWidth: 44, minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  title: { color: GREY[900], fontSize: 16, fontWeight: '700', textAlign: 'center' },
  list: { flexGrow: 1, paddingTop: 12, paddingBottom: 20 },
  loading: { flex: 1 },
  runner: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  nickname: { flex: 1, color: GREY[900], fontSize: 16, fontWeight: '700' },
  followingAction: {
    minWidth: 80,
    minHeight: 44,
    alignItems: 'stretch',
    justifyContent: 'center',
    flexShrink: 1,
  },
  followingLabel: {
    color: GREY[800],
    fontSize: 14,
    textAlign: 'center',
    backgroundColor: GREY[100],
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  notice: {
    marginHorizontal: 20,
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: GREY[900],
    fontSize: 14,
    color: GREY.WHITE,
    textAlign: 'center',
  },
});
