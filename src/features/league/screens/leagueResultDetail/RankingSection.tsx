import { t, useAppLanguage } from '~/i18n';
/**
 * RankingSection Component
 * 순위표 섹션
 *
 * 순위 상승 애니메이션:
 * - "나"가 위로 연속적으로 올라감 (멈춤 없음)
 * - 밀려나는 항목들이 시차를 두고 아래로 이동
 * - 스케일 효과로 이동 중인 항목 강조
 */

import { useRef, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Animated,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { GREY, PRIMARY } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { LeagueParticipant } from '../../models/League';
import { useRankMovement } from './useRankMovement';
import { LARGE_RANK_LINE_HEIGHT, RANK_ITEM_HEIGHT, RankItem } from './RankItem';

interface RankingSectionProps {
  participants: LeagueParticipant[];
  previousRank?: number | undefined;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  pageHeader?: React.ReactNode;
  variant?: 'result';
}

export const RankingSection = ({
  participants,
  previousRank,
  isRefreshing = false,
  onRefresh,
  pageHeader,
  variant,
}: RankingSectionProps) => {
  useAppLanguage();
  const isResult = variant === 'result';
  const { fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  // Two name lines plus one distance line, with the same height used by rank animations.
  const compactRowHeight = isResult ? 47 : RANK_ITEM_HEIGHT;
  const rowHeight = expanded
    ? 3 * Math.ceil(LARGE_RANK_LINE_HEIGHT * fontScale) + 32
    : compactRowHeight;
  const [showRules, setShowRules] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const hasPageHeader = pageHeader != null;
  const {
    displayOrder,
    displacedAnimations,
    isAnimating,
    myAnimatedScale,
    myAnimatedY,
    myCurrentRank,
    myIndex,
    myInitialIndex,
    totalSteps,
  } = useRankMovement(participants, previousRank, rowHeight);

  const flatListRef = useRef<FlatList<LeagueParticipant>>(null);

  // getItemLayout: FlatList 성능 최적화 및 initialScrollIndex 지원
  const getItemLayout = useCallback(
    (_: ArrayLike<LeagueParticipant> | null | undefined, index: number) => ({
      length: rowHeight,
      offset: (hasPageHeader ? headerHeight : 0) + rowHeight * index,
      index,
    }),
    [hasPageHeader, headerHeight, rowHeight],
  );

  // Keep the top three together when I finish near the top.
  const scrollToMyRank = useCallback(
    (animated = false) => {
      if (myIndex >= 0 && displayOrder.length > 0) {
        flatListRef.current?.scrollToIndex({
          index: myIndex,
          animated,
          viewPosition: isResult && myIndex < 3 ? 1 : 0.5,
        });
      }
    },
    [myIndex, displayOrder.length, isResult],
  );

  const revealMyRankWhenReady = useCallback(() => {
    if (hasPageHeader || isAnimating || myIndex < 0 || displayOrder.length === 0) {
      return;
    }

    requestAnimationFrame(() => {
      scrollToMyRank(false);
    });
  }, [displayOrder.length, hasPageHeader, isAnimating, myIndex, scrollToMyRank]);

  // 탭 포커스 시 "나"를 중앙에 배치
  useFocusEffect(
    useCallback(() => {
      revealMyRankWhenReady();
    }, [revealMyRankWhenReady]),
  );

  // onScrollToIndexFailed 핸들러 (아이템이 아직 렌더링되지 않은 경우)
  const onScrollToIndexFailed = useCallback(
    (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => {
      if (displayOrder.length === 0) {
        return;
      }

      const fallbackOffset = Math.max(0, info.averageItemLength * info.index);
      const safeIndex = Math.min(info.index, displayOrder.length - 1);

      flatListRef.current?.scrollToOffset({
        offset: fallbackOffset,
        animated: false,
      });

      requestAnimationFrame(() => {
        flatListRef.current?.scrollToIndex({
          index: safeIndex,
          animated: false,
          viewPosition: 0.5,
        });
      });
    },
    [displayOrder.length],
  );

  // renderItem 함수
  const renderItem = useCallback(
    ({ item: participant, index }: { item: LeagueParticipant; index: number }) => {
      // 애니메이션 중인 "나" 항목
      if (participant.isMe && isAnimating) {
        return (
          <Animated.View
            style={[
              styles.animatedItem,
              {
                transform: [{ translateY: myAnimatedY }, { scale: myAnimatedScale }],
              },
            ]}
          >
            {expanded ? (
              <RankItem
                participant={{ ...participant, rank: myCurrentRank }}
                expanded
                rowHeight={rowHeight}
              />
            ) : (
              <View style={styles.animatedMeContent}>
                <Text style={styles.animatedRank}>{myCurrentRank}</Text>
                <View style={styles.animatedAvatar} />
                <Text style={styles.animatedName}>{t('나')}</Text>
                <Text style={styles.animatedDistance}>
                  {RunningStatusFormat.distance(participant.distance)}
                </Text>
              </View>
            )}
          </Animated.View>
        );
      }

      // 애니메이션 중 밀려나는 항목들 ("나" 위의 항목들)
      if (isAnimating && myInitialIndex > 0) {
        const displacedIndex = myInitialIndex - 1 - index;
        if (
          displacedIndex >= 0 &&
          displacedIndex < totalSteps &&
          displacedIndex < displacedAnimations.length
        ) {
          return (
            <Animated.View
              style={[
                styles.displacedItem,
                {
                  transform: [{ translateY: displacedAnimations[displacedIndex]! }],
                },
              ]}
            >
              <RankItem
                participant={{
                  ...participant,
                  rank: index + 1,
                }}
                expanded={expanded}
                rowHeight={rowHeight}
              />
            </Animated.View>
          );
        }
      }

      // 일반 항목
      return (
        <RankItem
          participant={{
            ...participant,
            rank: index + 1,
          }}
          expanded={expanded}
          rowHeight={rowHeight}
          resultRow={isResult}
        />
      );
    },
    [
      isAnimating,
      myAnimatedY,
      myAnimatedScale,
      myCurrentRank,
      myInitialIndex,
      totalSteps,
      displacedAnimations,
      expanded,
      rowHeight,
      isResult,
    ],
  );

  // keyExtractor
  const keyExtractor = useCallback(
    (item: LeagueParticipant, index: number) => {
      if (item.isMe && isAnimating) {
        return `me-${item.rank}`;
      }
      if (isAnimating && myInitialIndex > 0) {
        const displacedIndex = myInitialIndex - 1 - index;
        if (
          displacedIndex >= 0 &&
          displacedIndex < totalSteps &&
          displacedIndex < displacedAnimations.length
        ) {
          return `displaced-${item.rank}-${index}`;
        }
      }
      return `${item.rank}`;
    },
    [isAnimating, myInitialIndex, totalSteps, displacedAnimations.length],
  );

  const heading = isResult ? (
    <Text accessibilityRole="header" style={[styles.title, styles.resultHeading]}>
      {t('순위')}
    </Text>
  ) : (
    <View style={styles.header}>
      <View style={styles.headingRow}>
        <Text style={styles.title}>{t('순위표')}</Text>
        <TouchableOpacity
          style={styles.rulesButton}
          onPress={() => setShowRules((value) => !value)}
          accessibilityRole="button"
          accessibilityLabel={t('순위 집계 안내')}
          accessibilityState={{ expanded: showRules }}
        >
          <Ionicons name="information-circle-outline" size={20} color={GREY[600]} />
        </TouchableOpacity>
      </View>
      {showRules && (
        <Text style={styles.description}>
          {t(
            '업로드 시각이 아닌 실제 러닝 종료 시각으로 집계해요. 시즌을 넘겨 달리면 종료한 시즌에 전체 거리가 반영돼요.',
          )}
        </Text>
      )}
    </View>
  );

  return (
    <View
      style={[
        styles.container,
        hasPageHeader && styles.containerExpanded,
        isResult && styles.resultContainer,
      ]}
    >
      {!hasPageHeader && heading}
      {/* 순위 리스트 (FlatList) */}
      <View style={styles.listContainer}>
        <FlatList
          ref={flatListRef}
          data={displayOrder}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          getItemLayout={getItemLayout}
          ListHeaderComponent={
            hasPageHeader ? (
              <View onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
                {pageHeader}
                {heading}
              </View>
            ) : undefined
          }
          onScrollToIndexFailed={onScrollToIndexFailed}
          onLayout={revealMyRankWhenReady}
          showsVerticalScrollIndicator={isResult}
          contentContainerStyle={
            isResult ? undefined : [styles.listContent, hasPageHeader && styles.listContentExpanded]
          }
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor={PRIMARY[600]}
              />
            ) : undefined
          }
        />

        {/* 하단 스크롤 힌트 (fade-out 그라데이션) */}
        {!isResult && (
          <LinearGradient
            colors={['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 1)']}
            style={styles.bottomFade}
            pointerEvents="none"
          />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY.WHITE,
    marginHorizontal: 16,
    marginTop: 23,
    borderRadius: 8,
    marginBottom: 100,
  },
  header: {
    padding: 16,
    alignItems: 'center',
  },
  headingRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rulesButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  containerExpanded: {
    marginHorizontal: 0,
    marginTop: 0,
    borderRadius: 0,
    backgroundColor: GREY[50],
  },
  resultContainer: {
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 0,
    backgroundColor: GREY.WHITE,
  },
  resultHeading: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Pretendard-SemiBold',
    fontWeight: '600',
    color: GREY[900],
  },
  description: {
    fontSize: 14,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[700],
    marginTop: 8,
    textAlign: 'center',
  },
  listContainer: {
    flex: 1,
    position: 'relative',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  listContentExpanded: {
    paddingHorizontal: 0,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 40,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  animatedItem: {
    zIndex: 10,
  },
  displacedItem: {
    zIndex: 5,
  },
  animatedMeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY[50],
    paddingHorizontal: 10,
    paddingVertical: 12,
    height: 56,
    gap: 12,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: PRIMARY[600],
    shadowColor: PRIMARY[900],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  animatedRank: {
    fontSize: 16,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: PRIMARY[600],
    minWidth: 24,
    textAlign: 'center',
  },
  animatedAvatar: {
    width: 32,
    height: 32,
    backgroundColor: PRIMARY[600],
    borderRadius: 4,
  },
  animatedName: {
    fontSize: 14,
    fontFamily: 'Pretendard-SemiBold',
    fontWeight: '600',
    color: PRIMARY[600],
    flex: 1,
  },
  animatedDistance: {
    fontSize: 14,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: PRIMARY[600],
  },
});
