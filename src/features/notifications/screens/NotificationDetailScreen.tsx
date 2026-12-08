import { useEffect, useRef } from 'react';
import { isAxiosError } from 'axios';
import { ActivityIndicator, Alert, ScrollView, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { type InfiniteData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { t as translateNow, useAppLanguage, useAppTranslation } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import { leagueService } from '~/features/league/api/leagueApi';
import { queryKeys } from '~/services/queryClient';
import { notificationService, type NotificationPage } from '../api/notificationApi';
import { Header, OfflineNotice, Retry } from '../components/NotificationScreenParts';
import { styles } from '../components/notificationStyles';

export function NotificationDetailScreen() {
  const translate = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Number(rawId);
  const language = useAppLanguage();
  const userId = useUserStore((state) => state.currentUser?.id);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.notifications.detail(userId, id, language),
    queryFn: () => notificationService.open(id, language),
    enabled: userId !== undefined && Number.isSafeInteger(id) && id > 0,
    staleTime: 0,
    retry: false,
  });
  useEffect(() => {
    const item = query.data;
    if (!item) return;
    const snapshot = getSessionSnapshot();
    const key = ['notifications', 'inbox', userId];
    void queryClient.cancelQueries({ queryKey: key }).then(() => {
      if (!isSessionCurrent(snapshot)) return;
      queryClient.setQueriesData<InfiniteData<NotificationPage>>(
        { queryKey: key },
        (previous) =>
          previous && {
            ...previous,
            pages: previous.pages.map((page) => ({
              ...page,
              content: page.content.map((row) =>
                row.id === item.id ? { ...row, readDatetime: item.readDatetime } : row,
              ),
            })),
          },
      );
      void queryClient.invalidateQueries({ queryKey: key });
    });
  }, [query.data, queryClient, userId]);
  const openLeaguePending = useRef(false);
  const openLeague = useMutation({
    mutationFn: async ({
      participantId,
      isCurrent,
    }: {
      participantId: number;
      isCurrent: () => boolean;
    }) => {
      if (!isCurrent()) return;
      try {
        const result = await leagueService.getResult(participantId);
        if (!isCurrent()) return;
        router.push({
          pathname: '/league/result',
          params: { resultData: JSON.stringify(result), participantId: String(participantId) },
        });
      } catch {
        if (isCurrent())
          Alert.alert(translateNow('조회 실패'), translateNow('리그 결과를 불러오지 못했어요.'));
      }
    },
  });
  const unavailable =
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    (isAxiosError(query.error) && query.error.response?.status === 404);
  return (
    <TopScreenSafeAreaView style={styles.container}>
      <Header title={translate('알림')} />
      {unavailable ? (
        <View style={styles.message}>
          <Text>{translate('알림을 찾을 수 없거나 보관 기간이 지났어요.')}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.button}
            onPress={() => router.dismissTo('/user/notifications')}
          >
            <Text>{translate('알림함')}</Text>
          </TouchableOpacity>
        </View>
      ) : !query.data && query.isPaused ? (
        <OfflineNotice />
      ) : query.isError && !query.data ? (
        <Retry
          onPress={() => {
            void query.refetch({ cancelRefetch: false });
          }}
        />
      ) : !query.data ? (
        <ActivityIndicator style={styles.message} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {query.isPaused ? (
            <OfflineNotice />
          ) : query.isRefetchError ? (
            <Retry
              onPress={() => {
                void query.refetch({ cancelRefetch: false });
              }}
            />
          ) : null}
          <Text style={styles.title}>{query.data.title}</Text>
          <Text style={styles.date}>
            {new Date(query.data.createdDatetime).toLocaleString(language)}
          </Text>
          <Text style={styles.body}>{query.data.body}</Text>
          {query.data.type === 'LEAGUE_RESULT' && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: openLeague.isPending, busy: openLeague.isPending }}
              style={styles.button}
              disabled={openLeague.isPending}
              onPress={() => {
                const participantId = query.data.leagueParticipantId;
                if (!participantId || openLeaguePending.current) return;
                const snapshot = getSessionSnapshot();
                const isScreenCurrent = captureLifetime();
                const isCurrent = () => isScreenCurrent() && isSessionCurrent(snapshot);
                openLeaguePending.current = true;
                openLeague.mutate(
                  { participantId, isCurrent },
                  {
                    onSettled: () => {
                      openLeaguePending.current = false;
                    },
                  },
                );
              }}
            >
              <Text>{translate('결과 확인')}</Text>
            </TouchableOpacity>
          )}
          {query.data.type === 'RUNNING_REMINDER' && (
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.button}
              onPress={() => router.dismissTo('/(tabs)/running')}
            >
              <Text>{translate('러닝하러 가기')}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
    </TopScreenSafeAreaView>
  );
}
