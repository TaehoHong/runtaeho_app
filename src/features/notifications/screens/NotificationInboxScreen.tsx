import { TouchableCard } from '~/shared/components/ui/Card';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { queryKeys } from '~/services/queryClient';
import { notificationService } from '../api/notificationApi';
import { Header, OfflineNotice, Retry } from '../components/NotificationScreenParts';
import { styles } from '../components/notificationStyles';

export function NotificationInboxScreen({ type }: { type?: 'NOTICE' }) {
  const translate = useAppTranslation();
  const language = useAppLanguage();
  const userId = useUserStore((state) => state.currentUser?.id);
  const query = useInfiniteQuery({
    queryKey: queryKeys.notifications.inbox(userId, language, type),
    queryFn: ({ pageParam, signal }) => notificationService.list(language, pageParam, signal, type),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => (page.hasNext && page.cursor !== null ? page.cursor : undefined),
    enabled: userId !== undefined,
    staleTime: 0,
  });
  const refetch = query.refetch;
  useFocusEffect(
    useCallback(() => {
      if (userId !== undefined) void refetch();
    }, [refetch, userId]),
  );
  const items = query.data?.pages.flatMap((page) => page.content) ?? [];
  const refresh = () => {
    if (query.fetchStatus === 'idle') void query.refetch({ cancelRefetch: false });
  };
  const loadNext = () => {
    if (query.hasNextPage && query.fetchStatus === 'idle') {
      void query.fetchNextPage({ cancelRefetch: false });
    }
  };
  return (
    <TopScreenSafeAreaView style={styles.container}>
      <Header title={type === 'NOTICE' ? translate('공지사항') : translate('알림함')} settings />
      {!query.data && query.isPaused ? (
        <OfflineNotice />
      ) : query.isPending ? (
        <ActivityIndicator style={styles.message} />
      ) : query.isError && !query.data ? (
        <Retry onPress={refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.inbox}
          data={items}
          keyExtractor={(item) => String(item.id)}
          refreshing={query.isRefetching}
          ListHeaderComponent={
            query.isPaused ? (
              <OfflineNotice />
            ) : query.isRefetchError ? (
              <Retry onPress={refresh} />
            ) : null
          }
          onRefresh={refresh}
          onEndReached={() => {
            if (!query.isFetchNextPageError) loadNext();
          }}
          renderItem={({ item }) => (
            <TouchableCard
              accessibilityRole="button"
              style={styles.item}
              onPress={() =>
                router.push({
                  pathname: '/user/notification',
                  params: { id: String(item.id) },
                })
              }
            >
              <View style={styles.row}>
                <Text style={styles.title}>{item.title}</Text>
                {!item.readDatetime && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{translate('읽지 않음')}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.body} numberOfLines={2}>
                {item.body}
              </Text>
              <Text style={styles.date}>
                {new Date(item.createdDatetime).toLocaleString(language)}
              </Text>
            </TouchableCard>
          )}
          ListEmptyComponent={
            query.isPaused ? null : (
              <Text style={styles.empty}>{translate('아직 받은 알림이 없어요.')}</Text>
            )
          }
          ListFooterComponent={
            query.isFetchNextPageError && !query.isPaused ? (
              <Retry onPress={loadNext} />
            ) : query.isFetchingNextPage && !query.isPaused ? (
              <ActivityIndicator />
            ) : (
              <Text
                style={[
                  styles.note,
                  styles.footerNote,
                  items.length === 0 && !query.isPaused && styles.emptyNote,
                ]}
              >
                {translate('알림은 90일 동안 보관돼요.')}
              </Text>
            )
          }
        />
      )}
    </TopScreenSafeAreaView>
  );
}
