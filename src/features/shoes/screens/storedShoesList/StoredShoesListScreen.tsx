import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SwipeListView } from 'react-native-swipe-list-view';
import { TopScreenSafeAreaView } from '~/shared/components';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { cardStyle, headerTitleStyle, UI, GREY, RED } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { ShoeViewModel } from '../../models/Shoe';
import { ShoeListFooter } from '../../components/ShoeListFooter';
import { useShoeActionConfirmation } from '../../hooks/useShoeActionConfirmation';
import { useShoeViewModel } from '../../hooks/useShoeViewModel';
import { StoredShoeActionDialog, type StoredShoeConfirmation } from './StoredShoeActionDialog';

const SWIPE_ACTIONS_WIDTH = 2 * (57 + UI.space);

/**
 * 신발 보관함 화면
 */
interface StoredShoesListViewProps {
  onClose?: () => void;
}

export const StoredShoesListScreen: React.FC<StoredShoesListViewProps> = ({ onClose }) => {
  useAppLanguage();
  const {
    shoeViewModels,
    isLoading,
    enableShoe,
    deleteShoe,
    refreshShoes,
    loadMoreShoes,
    isFetchingNextPage,
    listError,
    retryShoes,
  } = useShoeViewModel(false);

  // UI 전용 로컬 상태
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [openShoeKey, setOpenShoeKey] = useState<string | null>(null);
  const { dialog, showConfirmation, cancelConfirmation, confirmShoeAction } =
    useShoeActionConfirmation<StoredShoeConfirmation>(({ action, shoe }) =>
      action === 'restore' ? enableShoe(shoe.id) : deleteShoe(shoe.id),
    );

  useEffect(() => {
    if (isLoading) setOpenShoeKey(null);
  }, [isLoading]);

  // 새로고침
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshShoes();
    setIsRefreshing(false);
  };

  // 보관된 신발만 필터링 (isAchieved는 !isEnabled와 동일)
  const storedShoes = shoeViewModels.filter((shoe) => shoe.isAchieved);

  return (
    <SafeAreaProvider>
      <TopScreenSafeAreaView style={styles.container}>
        {/* 헤더 */}
        <Header onClose={onClose} />

        {/* 메인 컨텐츠 */}
        {isLoading ? (
          <LoadingState />
        ) : (
          <SwipeListView
            data={storedShoes}
            keyExtractor={(item) => `stored-shoe-${item.id}`}
            renderItem={({ item }) => (
              <ShoeCard shoe={item} isOpen={openShoeKey === `stored-shoe-${item.id}`} />
            )}
            renderHiddenItem={({ item }) => (
              <HiddenActionButtons
                shoeName={item.displayName}
                onTakeOut={() => showConfirmation({ action: 'restore', shoe: item })}
                onDelete={() => showConfirmation({ action: 'delete', shoe: item })}
              />
            )}
            ListEmptyComponent={listError ? null : <EmptyState />}
            onEndReached={listError ? null : loadMoreShoes}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              <ShoeListFooter loading={isFetchingNextPage} error={listError} onRetry={retryShoes} />
            }
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
            contentContainerStyle={
              storedShoes.length === 0 ? styles.emptyListContent : styles.listContent
            }
            showsVerticalScrollIndicator={false}
            rightOpenValue={-SWIPE_ACTIONS_WIDTH}
            onRowOpen={(key) => setOpenShoeKey(String(key))}
            onRowClose={(key) =>
              setOpenShoeKey((current) => (current === String(key) ? null : current))
            }
            recalculateHiddenLayout
            disableRightSwipe
            closeOnRowPress
            closeOnScroll
          />
        )}

        <StoredShoeActionDialog
          confirmation={dialog?.confirmation ?? null}
          visible={dialog !== null && dialog.status !== 'hidden'}
          isConfirming={dialog?.status === 'confirming'}
          onConfirm={confirmShoeAction}
          onCancel={cancelConfirmation}
        />
      </TopScreenSafeAreaView>
    </SafeAreaProvider>
  );
};

// ========== 내부 컴포넌트들 ==========

/**
 * 헤더 컴포넌트
 * Figma: 뒤로가기 + "신발 보관함"
 */
interface HeaderProps {
  onClose?: (() => void) | undefined;
}

const Header: React.FC<HeaderProps> = ({ onClose }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.header}>
      {onClose ? (
        <TouchableOpacity
          onPress={onClose}
          style={styles.backButton}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
      ) : (
        <View style={styles.backButton} />
      )}
      <Text style={styles.headerTitle}>{t('신발 보관함')}</Text>
      <View style={styles.placeholder} />
    </View>
  );
};

/**
 * 신발 카드 컴포넌트 (보이는 부분)
 */
interface ShoeCardProps {
  shoe: ShoeViewModel;
  isOpen: boolean;
  swipeAnimatedValue?: Animated.Value;
}

const ShoeCard: React.FC<ShoeCardProps> = ({ shoe, isOpen, swipeAnimatedValue }) => {
  const t = useAppTranslation();
  const translateX = swipeAnimatedValue?.interpolate({
    inputRange: [-SWIPE_ACTIONS_WIDTH, 0],
    outputRange: [SWIPE_ACTIONS_WIDTH, 0],
    extrapolate: 'clamp',
  });
  return (
    <View style={styles.shoeItemContent}>
      <Animated.View
        style={[
          styles.shoeItemInner,
          {
            marginRight: isOpen ? SWIPE_ACTIONS_WIDTH : 0,
            transform: [{ translateX: translateX ?? 0 }],
          },
        ]}
      >
        <View style={styles.shoeItemImageContainer}>
          <Icon name="shoe" size={24} />
        </View>
        <View style={styles.shoeItemInfo}>
          <Text style={styles.shoeItemName}>{shoe.displayName}</Text>
          <View style={styles.shoeItemDistance}>
            <Text style={styles.shoeItemDistanceText}>{t('누적 거리')}</Text>
            <Text style={styles.shoeItemDistanceText}>
              {RunningStatusFormat.distance(shoe.totalDistance, { fractionDigits: 1 })}
            </Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
};

/**
 * 숨겨진 액션 버튼들 (스와이프 시 노출)
 */
interface HiddenActionButtonsProps {
  shoeName: string;
  onTakeOut: () => void;
  onDelete: () => void;
}

const HiddenActionButtons: React.FC<HiddenActionButtonsProps> = ({
  shoeName,
  onTakeOut,
  onDelete,
}) => {
  const t = useAppTranslation();
  return (
    <View style={styles.hiddenActionsContainer}>
      <TouchableOpacity
        style={styles.actionButtonTakeOut}
        onPress={onTakeOut}
        accessibilityRole="button"
        accessibilityLabel={t('{{shoeName}} 보관함에서 꺼내기', { shoeName })}
      >
        <Icon name="unpack" size={24} tintColor={GREY[800]} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionButtonDelete}
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={t('{{shoeName}} 삭제', { shoeName })}
      >
        <Icon name="treshcan" size={24} tintColor={RED[600]} />
      </TouchableOpacity>
    </View>
  );
};

/**
 * 빈 상태
 */
const EmptyState: React.FC = () => {
  const t = useAppTranslation();
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>{t('보관된 신발이 없어요.')}</Text>
    </View>
  );
};

/**
 * 로딩 상태
 */
const LoadingState: React.FC = () => {
  useAppLanguage();
  return (
    <View style={styles.loadingState}>
      <ActivityIndicator size="large" color={GREY[800]} />
    </View>
  );
};

// ========== 스타일 ==========

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },

  // ===== 헤더 =====
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    minHeight: UI.headerHeight,
  },
  backButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: { ...headerTitleStyle, flex: 1 },
  placeholder: {
    width: 24,
    height: 24,
  },

  // ===== 신발 리스트 아이템 =====
  shoeItemContent: {
    overflow: 'hidden',
    paddingBottom: UI.gap,
    marginHorizontal: UI.margin,
  },
  shoeItemInner: {
    ...cardStyle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.gap,
  },
  hiddenActionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flex: 1,
    marginBottom: UI.gap,
    marginRight: 20,
    gap: UI.space,
  },
  shoeItemImageContainer: {
    width: 52,
    height: 52,
    backgroundColor: GREY[50],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shoeItemInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  shoeItemName: {
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 18,
  },
  shoeItemDistance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  shoeItemDistanceText: {
    flexShrink: 1,
    fontSize: UI.label,
    fontWeight: '500',
    color: GREY[700],
    fontFamily: 'Pretendard',
    lineHeight: 16,
  },

  // ===== 액션 버튼 =====
  actionButtonDelete: {
    width: 57,
    height: '100%',
    backgroundColor: RED[50],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtonTakeOut: {
    width: 57,
    height: '100%',
    backgroundColor: GREY[100],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ===== 리스트 =====
  listContent: {
    paddingTop: UI.gap,
    paddingBottom: 20,
  },
  emptyListContent: {
    flexGrow: 1,
  },

  // ===== 빈 상태 =====
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyStateText: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    fontFamily: 'Pretendard',
    textAlign: 'center',
    lineHeight: 24,
  },

  // ===== 로딩 상태 =====
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
