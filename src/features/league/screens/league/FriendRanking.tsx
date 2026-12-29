import { useRouter } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FollowStatus } from '~/features/follow/components/FollowControls';
import { useFollowSession, useFriendRanking } from '~/features/follow/queries/followQueries';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI } from '~/shared/styles';
import {
  getMainTabBarScrollContentPaddingBottom,
  getTopScreenEdgesForPlatform,
} from '~/shared/utils/safeAreaPolicy';
import { RankItem } from '../leagueResultDetail/RankItem';

function weekDate(date: string, locale: 'ko' | 'ja') {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const day = new Date(`${date}T00:00:00Z`);
  return `${day.getUTCMonth() + 1}.${day.getUTCDate()} (${formatter.format(day)})`;
}

export function FriendRanking() {
  const focused = useIsFocused();
  return focused ? <FriendRankingContent /> : null;
}

function FriendRankingContent() {
  const router = useRouter();
  const t = useAppTranslation();
  const language = useAppLanguage();
  const session = useFollowSession();
  const { fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const parentInset = getTopScreenEdgesForPlatform(Platform.OS).includes('bottom') ? bottom : 0;
  const paddingBottom = getMainTabBarScrollContentPaddingBottom(bottom, fontScale) - parentInset;
  const query = useFriendRanking(session);
  const { refetch } = query;
  const refresh = () => {
    void refetch();
  };
  const data = query.data;
  const failed = query.isError || query.isPaused;
  if (failed) {
    return (
      <View style={styles.screen}>
        <FollowStatus title={t('친구 순위를 불러오지 못했어요')} announce>
          <ActionButton label={t('다시 시도')} variant="quiet" onPress={refresh} />
        </FollowStatus>
      </View>
    );
  }
  if (!data) return <ActivityIndicator style={styles.screen} color={UI.accent} />;

  const entries = query.isFetching ? [] : data.entries.filter((entry) => entry.distance > 0);
  const hasFriendRecord = entries.some((entry) => !entry.me);
  const noFriends = data.followingCount === 0;
  const header = (
    <View style={styles.heading}>
      <View style={styles.period}>
        <Text style={styles.title} accessibilityRole="header">
          {t('이번 주')}
        </Text>
        <Text
          style={styles.date}
        >{`${weekDate(data.startDate, language)} – ${weekDate(data.endDate, language)}`}</Text>
      </View>
      <ActionButton
        variant="text"
        label={t('친구 관리')}
        onPress={() => router.push({ pathname: '/user/friends' })}
      />
    </View>
  );
  const empty =
    !query.isFetching && !hasFriendRecord ? (
      <View style={styles.emptyState}>
        <Text style={[styles.title, styles.emptyTitle]}>
          {t(noFriends ? '아직 팔로우한 친구가 없어요' : '친구가 공유한 기록이 없어요')}
        </Text>
        {noFriends && (
          <View style={styles.searchAction}>
            <ActionButton
              variant="quiet"
              label={t('친구 찾기')}
              onPress={() => router.push({ pathname: '/user/friends', params: { search: '1' } })}
            />
          </View>
        )}
      </View>
    ) : null;
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[styles.list, { paddingBottom }]}
      data={entries}
      keyExtractor={(entry) => String(entry.id)}
      refreshControl={<RefreshControl refreshing={query.isFetching} onRefresh={refresh} />}
      ListHeaderComponent={header}
      ListFooterComponent={entries.length ? empty : null}
      ListFooterComponentStyle={styles.empty}
      ListEmptyComponent={empty}
      renderItem={({ item }) => (
        <RankItem
          participant={{
            ...item,
            profileImageUrl: null,
            isBot: false,
            isMe: item.me,
          }}
          expanded={fontScale > 1.3}
          friendRow
          hideRank={entries.length === 1 && item.me}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  list: { flexGrow: 1, paddingHorizontal: UI.margin },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
    paddingTop: 20,
    paddingBottom: 16,
  },
  period: { flex: 1, gap: 6 },
  title: { color: GREY[900], fontSize: UI.title, fontWeight: '700' },
  date: { color: GREY[700], fontSize: UI.label },
  empty: { flex: 1 },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    paddingVertical: 24,
  },
  emptyTitle: { textAlign: 'center' },
  searchAction: { minWidth: 116, maxWidth: '100%' },
});
