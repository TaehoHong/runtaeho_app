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
import {
  Animated,
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { useFocusEffect } from 'expo-router';
import { cardShadow, GREY, UI } from '~/shared/styles';
import type { LeagueParticipant } from '../../models/League';
import { useRankMovement } from './useRankMovement';
import { LARGE_RANK_LINE_HEIGHT, RANK_ITEM_HEIGHT, RankItem } from './RankItem';
import { RankingRulesButton } from './RankingRulesButton';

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
  const rowHeight = expanded
    ? 3 * Math.ceil(LARGE_RANK_LINE_HEIGHT * fontScale) + 32
    : RANK_ITEM_HEIGHT;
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
            <RankItem
              participant={{ ...participant, rank: myCurrentRank }}
              expanded={expanded}
              rowHeight={rowHeight}
              resultRow={isResult}
            />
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
        <RankingRulesButton />
      </View>
    </View>
  );

  return (
    <View
      style={[
        styles.container,
        !isResult && !hasPageHeader && styles.board,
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
                tintColor={UI.accent}
              />
            ) : undefined
          }
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY.WHITE,
    marginHorizontal: UI.margin,
    marginTop: UI.gap,
    borderRadius: UI.radius,
    marginBottom: 100,
  },
  board: {
    ...cardShadow,
    maxHeight: 46 + 5 * RANK_ITEM_HEIGHT + UI.padding,
    paddingBottom: UI.padding,
  },
  header: {
    paddingLeft: UI.padding,
    paddingRight: 4,
    paddingTop: 2,
    alignItems: 'center',
  },
  headingRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    backgroundColor: UI.background,
  },
  resultHeading: {
    fontSize: UI.title,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    lineHeight: 26,
    paddingBottom: 8,
  },
  title: {
    fontSize: UI.title,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[900],
  },
  listContainer: {
    flex: 1,
    position: 'relative',
  },
  listContent: {
    paddingHorizontal: UI.padding,
  },
  listContentExpanded: {
    paddingHorizontal: 0,
    paddingBottom: UI.padding,
  },
  animatedItem: {
    zIndex: 10,
  },
  displacedItem: {
    zIndex: 5,
  },
});
