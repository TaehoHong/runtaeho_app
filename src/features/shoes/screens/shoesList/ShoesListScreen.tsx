import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Animated,
  Modal,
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
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { cardStyle, headerTitleStyle, UI, GREY, PRIMARY, RED } from '~/shared/styles';
import { RunningStatusFormat } from '~/shared/utils/formatters';
import type { ShoeViewModel } from '../../models/Shoe';
import { ShoeListFooter } from '../../components/ShoeListFooter';
import { useShoeActionConfirmation } from '../../hooks/useShoeActionConfirmation';
import { useShoeViewModel } from '../../hooks/useShoeViewModel';
import { AddShoeScreen } from '../addShoe/AddShoeScreen';
import { EditShoeScreen } from '../EditShoeScreen';
import { StoredShoesListScreen } from '../storedShoesList/StoredShoesListScreen';
import { OwnedShoeActionDialog, type OwnedShoeConfirmation } from './OwnedShoeActionDialog';

/**
 * 신발 목록 화면
 */
const SWIPE_ACTIONS_WIDTH = 3 * (57 + UI.space);

interface ShoesListViewProps {
  onClose?: () => void;
}

export const ShoesListScreen: React.FC<ShoesListViewProps> = ({ onClose }) => {
  useAppLanguage();
  const {
    mainShoeViewModel,
    shoeViewModels,
    isLoading,
    handleSetMainShoe,
    disableShoe,
    deleteShoe,
    refreshShoes,
    loadMoreShoes,
    hasMoreShoes,
    isFetchingNextPage,
    listError,
    retryShoes,
  } = useShoeViewModel(true);

  // UI 전용 로컬 상태
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [openShoeKey, setOpenShoeKey] = useState<string | null>(null);
  const swipeListRef = useRef<SwipeListView<ShoeViewModel>>(null);
  const { dialog, showConfirmation, cancelConfirmation, confirmShoeAction } =
    useShoeActionConfirmation<OwnedShoeConfirmation>(({ action, shoe }) =>
      action === 'archive' ? disableShoe(shoe.id) : deleteShoe(shoe.id),
    );
  const [showStoredShoesView, setShowStoredShoesView] = useState(false);
  const [showAddShoeView, setShowAddShoeView] = useState(false);
  const [shoeToEdit, setShoeToEdit] = useState<ShoeViewModel | null>(null);

  useEffect(() => {
    if (isLoading) setOpenShoeKey(null);
  }, [isLoading]);

  // 상단 대표 신발은 등록 순서와 관계없이 스크롤 전에 표시한다.
  useEffect(() => {
    if (hasMoreShoes && !mainShoeViewModel && !listError) void loadMoreShoes();
  }, [hasMoreShoes, mainShoeViewModel, listError, loadMoreShoes, shoeViewModels.length]);

  useFocusEffect(
    useCallback(() => {
      setOpenShoeKey(null);
      swipeListRef.current?.closeAllOpenRows();
    }, []),
  );

  // 열린 스와이프 행 닫기
  const closeOpenRows = () => {
    setOpenShoeKey(null);
    swipeListRef.current?.closeAllOpenRows();
  };

  // 새로고침
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshShoes();
    setIsRefreshing(false);
  };

  // 대표 신발 설정
  const handleSetMain = async (shoeId: number) => {
    closeOpenRows();
    try {
      await handleSetMainShoe(shoeId);
      console.log('✅ [ShoesListView] 대표 신발 설정 완료:', shoeId);
    } catch (error) {
      console.error('❌ [ShoesListView] 대표 신발 설정 실패:', error);
    }
  };

  const requestConfirmation = (action: OwnedShoeConfirmation['action'], shoe: ShoeViewModel) => {
    closeOpenRows();
    showConfirmation({ action, shoe });
  };

  // 활성화된 신발만 필터링
  const activeShoes = shoeViewModels.filter((shoe) => !shoe.isAchieved);

  return (
    <SafeAreaProvider>
      <TopScreenSafeAreaView style={styles.container}>
        {/* 헤더 */}
        <Header onClose={onClose} onAddPress={() => setShowAddShoeView(true)} />

        {/* 메인 컨텐츠 */}
        {isLoading ? (
          <LoadingState />
        ) : (
          <SwipeListView
            ref={swipeListRef}
            data={activeShoes}
            keyExtractor={(item) => `shoe-${item.id}`}
            ListHeaderComponent={
              <>
                {/* 대표 신발 카드 */}
                {mainShoeViewModel && <MainShoeCard shoe={mainShoeViewModel} />}

                {/* 섹션 헤더 */}
                <SectionHeader onManageStoragePress={() => setShowStoredShoesView(true)} />
              </>
            }
            renderItem={({ item }) => (
              <ShoeCard
                shoe={item}
                isOpen={openShoeKey === `shoe-${item.id}`}
                onPress={() => setShoeToEdit(item)}
              />
            )}
            renderHiddenItem={({ item }) => (
              <HiddenActionButtons
                shoeName={item.displayName}
                onSetMain={() => handleSetMain(item.id)}
                onStorage={() => requestConfirmation('archive', item)}
                onDelete={() => requestConfirmation('delete', item)}
              />
            )}
            ListEmptyComponent={
              listError ? null : <EmptyState onAddPress={() => setShowAddShoeView(true)} />
            }
            onEndReached={listError ? null : loadMoreShoes}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              <ShoeListFooter loading={isFetchingNextPage} error={listError} onRetry={retryShoes} />
            }
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
            contentContainerStyle={
              activeShoes.length === 0 ? styles.emptyListContent : styles.listContent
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

        <OwnedShoeActionDialog
          confirmation={dialog?.confirmation ?? null}
          visible={dialog !== null && dialog.status !== 'hidden'}
          isConfirming={dialog?.status === 'confirming'}
          onConfirm={confirmShoeAction}
          onCancel={cancelConfirmation}
        />

        {/* 보관 신발 목록 모달 */}
        {showStoredShoesView && (
          <Modal
            visible={showStoredShoesView}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setShowStoredShoesView(false)}
          >
            <StoredShoesListScreen onClose={() => setShowStoredShoesView(false)} />
          </Modal>
        )}

        {/* 신발 추가 모달 */}
        {showAddShoeView && (
          <Modal
            visible={showAddShoeView}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setShowAddShoeView(false)}
          >
            <AddShoeScreen
              onClose={() => setShowAddShoeView(false)}
              onSuccess={() => {
                refreshShoes();
              }}
            />
          </Modal>
        )}

        {/* 신발 수정 모달 */}
        {shoeToEdit && (
          <Modal
            visible
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setShoeToEdit(null)}
          >
            <EditShoeScreen
              shoe={shoeToEdit}
              onClose={() => setShoeToEdit(null)}
              onSuccess={() => {
                refreshShoes();
              }}
            />
          </Modal>
        )}
      </TopScreenSafeAreaView>
    </SafeAreaProvider>
  );
};

// ========== 내부 컴포넌트들 ==========

/**
 * 헤더 컴포넌트
 * Figma: 뒤로가기 + "내 신발" + 추가 버튼
 */
interface HeaderProps {
  onClose?: (() => void) | undefined;
  onAddPress: () => void;
}

const Header: React.FC<HeaderProps> = ({ onClose, onAddPress }) => {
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
      <Text style={styles.headerTitle}>{t('내 신발')}</Text>
      <TouchableOpacity
        onPress={onAddPress}
        style={styles.addButton}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('신발 추가')}
      >
        <Ionicons name="add-circle-outline" size={24} color={GREY[900]} />
      </TouchableOpacity>
    </View>
  );
};

/**
 * 대표 신발 카드
 * Figma: 상단 큰 카드 (이미지 + 브랜드/모델 + 누적 거리)
 */
interface MainShoeCardProps {
  shoe: ShoeViewModel;
}

const MainShoeCard: React.FC<MainShoeCardProps> = ({ shoe }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.mainShoeCard}>
      {/* 이미지 영역 */}
      <View style={styles.mainShoeImageContainer}>
        <Icon name="shoe" size={41} />
      </View>

      {/* 정보 영역 */}
      <View style={styles.mainShoeInfo}>
        <Text style={styles.mainShoeBrand}>{shoe.brand}</Text>
        <Text style={styles.mainShoeModel}>{shoe.model}</Text>
        <View style={styles.mainShoeDistance}>
          <Text style={styles.mainShoeDistanceText}>{t('누적 거리')}</Text>
          <Text style={styles.mainShoeDistanceText}>
            {RunningStatusFormat.distance(shoe.totalDistance, { fractionDigits: 1 })}
          </Text>
        </View>
      </View>
    </View>
  );
};

/**
 * 섹션 헤더
 * Figma: "보유 신발 목록" + "보관 신발 관리"
 */
interface SectionHeaderProps {
  onManageStoragePress: () => void;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ onManageStoragePress }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{t('보유 신발 목록')}</Text>
      <TouchableOpacity onPress={onManageStoragePress} accessibilityRole="button">
        <Text style={styles.sectionLink}>{t('보관 신발 관리')}</Text>
      </TouchableOpacity>
    </View>
  );
};

/**
 * 신발 카드 컴포넌트 (보이는 부분)
 */
interface ShoeCardProps {
  shoe: ShoeViewModel;
  onPress: () => void;
  isOpen: boolean;
  swipeAnimatedValue?: Animated.Value;
}

const ShoeCard: React.FC<ShoeCardProps> = ({ shoe, onPress, isOpen, swipeAnimatedValue }) => {
  const t = useAppTranslation();
  return (
    <TouchableOpacity
      style={styles.shoeItemContent}
      onPress={onPress}
      activeOpacity={1.0}
      accessibilityRole="button"
      accessibilityHint={t('신발 수정')}
    >
      <Animated.View
        style={[
          styles.shoeItemInner,
          {
            marginRight: isOpen ? SWIPE_ACTIONS_WIDTH : 0,
            transform: [
              {
                translateX:
                  swipeAnimatedValue?.interpolate({
                    inputRange: [-SWIPE_ACTIONS_WIDTH, 0],
                    outputRange: [SWIPE_ACTIONS_WIDTH, 0],
                    extrapolate: 'clamp',
                  }) ?? 0,
              },
            ],
          },
        ]}
      >
        {!isOpen && (
          <View style={styles.shoeItemImageContainer}>
            <Icon name="shoe" size={24} />
          </View>
        )}
        <View style={styles.shoeItemInfo}>
          <Text
            style={styles.shoeItemName}
            numberOfLines={2}
            ellipsizeMode="tail"
            adjustsFontSizeToFit={isOpen}
            minimumFontScale={0.5}
          >
            {shoe.displayName}
          </Text>
          <View style={styles.shoeItemDistance}>
            <Text
              style={styles.shoeItemDistanceValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {RunningStatusFormat.distance(shoe.totalDistance, { fractionDigits: 1 })}
            </Text>
          </View>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

/**
 * 숨겨진 액션 버튼들 (스와이프 시 노출)
 */
interface HiddenActionButtonsProps {
  shoeName: string;
  swipeAnimatedValue?: Animated.Value;
  onSetMain: () => void;
  onStorage: () => void;
  onDelete: () => void;
}

const HiddenActionButtons: React.FC<HiddenActionButtonsProps> = ({
  shoeName,
  swipeAnimatedValue,
  onSetMain,
  onStorage,
  onDelete,
}) => {
  const t = useAppTranslation();
  return (
    <Animated.View
      style={[
        styles.hiddenActionsContainer,
        {
          opacity:
            swipeAnimatedValue?.interpolate({
              inputRange: [-1, 0],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            }) ?? 0,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.actionButtonMain}
        onPress={onSetMain}
        accessibilityRole="button"
        accessibilityLabel={t('{{shoeName}} 대표 신발로 설정', { shoeName })}
      >
        <Icon name="confirm" size={24} tintColor={PRIMARY[950]} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionButtonStorage}
        onPress={onStorage}
        accessibilityRole="button"
        accessibilityLabel={t('{{shoeName}} 보관', { shoeName })}
      >
        <Icon name="store" size={24} tintColor={GREY[800]} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionButtonDelete}
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={t('{{shoeName}} 삭제', { shoeName })}
      >
        <Icon name="treshcan" size={24} tintColor={RED[600]} />
      </TouchableOpacity>
    </Animated.View>
  );
};

/**
 * 빈 상태
 */
const EmptyState: React.FC<{ onAddPress: () => void }> = ({ onAddPress }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>{t('보유한 신발이 없어요.')}</Text>
      <View style={styles.emptyAddButton}>
        <ActionButton label={t('신발 추가')} onPress={onAddPress} />
      </View>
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
  addButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },

  // ===== 대표 신발 카드 =====
  mainShoeCard: {
    ...cardStyle,
    flexDirection: 'row',
    marginHorizontal: UI.margin,
    marginTop: UI.gap,
    gap: UI.gap,
  },
  mainShoeImageContainer: {
    width: 130,
    minHeight: 81,
    alignSelf: 'center',
    paddingVertical: 4,
    backgroundColor: GREY[50],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  mainShoeInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: UI.space,
  },
  mainShoeBrand: {
    fontSize: 13,
    fontWeight: '500',
    color: GREY[500],
    lineHeight: 16,
  },
  mainShoeModel: {
    fontSize: 18,
    fontWeight: '700',
    color: GREY[900],
    lineHeight: 22,
  },
  mainShoeDistance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 0,
  },
  mainShoeDistanceText: {
    fontSize: UI.body,
    fontWeight: '400',
    color: GREY[700],
    lineHeight: 18,
  },

  // ===== 섹션 헤더 =====
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
    marginTop: UI.gap,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: UI.title,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard',
    lineHeight: 20,
  },
  sectionLink: {
    fontSize: UI.label,
    fontWeight: '500',
    color: GREY[600],
    fontFamily: 'Pretendard',
    lineHeight: 16,
  },

  // ===== 신발 리스트 아이템 =====
  shoeItemContent: {
    overflow: 'hidden',
    paddingBottom: UI.gap,
    marginHorizontal: UI.margin,
  },
  shoeItemInner: {
    ...cardStyle,
    minHeight: 52 + 2 * UI.padding,
    flexDirection: 'row',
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
  shoeItemDistanceValue: {
    flexShrink: 1,
    fontSize: UI.label,
    fontWeight: '500',
    color: GREY[700],
    fontFamily: 'Pretendard',
    lineHeight: 16,
  },

  // ===== 액션 버튼 =====
  actionButtonMain: {
    width: 57,
    height: '100%',
    backgroundColor: PRIMARY[50],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtonStorage: {
    width: 57,
    height: '100%',
    backgroundColor: GREY[100],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtonDelete: {
    width: 57,
    height: '100%',
    backgroundColor: RED[50],
    borderRadius: UI.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ===== 리스트 =====
  listContent: {
    paddingBottom: 20,
  },
  emptyListContent: {
    flexGrow: 1,
  },

  // ===== 빈 상태 =====
  emptyAddButton: {
    marginTop: UI.gap,
    minWidth: 120,
    maxWidth: '100%',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyStateText: {
    fontSize: UI.body,
    fontWeight: '500',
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
