/**
 * 아바타 화면 (메인)
 */

import React, { useCallback, useState } from 'react';
import { Modal, BackHandler, View, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from 'expo-router/react-navigation';
import { CHARACTER_PREVIEW } from '../../models/avatarConstants';
import { useAvatarCatalogProgress } from '../../queries/avatarQueries';
import { useAvatarViewModel } from '../../hooks/useAvatarViewModel';
import { AvatarHeader } from './AvatarHeader';
import { AvatarPreview } from './AvatarPreview';
import { BottomButtons } from './BottomButtons';
import { CatalogPanel, useCatalogPreferences } from './CatalogPanel';
import { DiscardChangesModal } from './DiscardChangesModal';
import { InsufficientPointsAlert } from './InsufficientPointsAlert';
import { PurchaseModal } from './PurchaseModal';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GREY, RED, UI } from '~/shared/styles';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import {
  getSessionSnapshot,
  isSessionCurrent,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';

interface AvatarViewProps {
  onClose: () => void;
}

/**
 * 아바타 메인 화면
 */
export const AvatarScreen: React.FC<AvatarViewProps> = ({ onClose }) => {
  return (
    <SafeAreaProvider>
      <AvatarViewContent onClose={onClose} />
    </SafeAreaProvider>
  );
};

/**
 * 아바타 화면 내부 컨텐츠
 */
const AvatarViewContent: React.FC<AvatarViewProps> = ({ onClose }) => {
  const viewModel = useAvatarViewModel();
  const progress = useAvatarCatalogProgress();
  const insets = useSafeAreaInsets();
  const [book, setBook] = useState(false);
  const bookPreferences = useCatalogPreferences();
  const { cancelChanges } = viewModel;
  const captureLifetime = useScreenLifetime();
  const [discardRequest, setDiscardRequest] = useState<{
    isScreenCurrent: () => boolean;
    session: SessionSnapshot;
  } | null>(null);

  // 뒤로가기 버튼 핸들러: 캐릭터에 원래 상태 복원 후 화면 닫기
  const handleClose = useCallback(() => {
    if (viewModel.isLoading) return;
    if (!viewModel.hasChanges) {
      onClose();
      return;
    }
    setDiscardRequest({ isScreenCurrent: captureLifetime(), session: getSessionSnapshot() });
  }, [captureLifetime, onClose, viewModel.hasChanges, viewModel.isLoading]);

  const handleDiscard = () => {
    setDiscardRequest(null);
    if (
      !discardRequest?.isScreenCurrent() ||
      !isSessionCurrent(discardRequest.session) ||
      viewModel.isLoading
    )
      return;
    cancelChanges();
    onClose();
  };

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        handleClose();
        return true;
      });
      return () => subscription.remove();
    }, [handleClose]),
  );

  return (
    <View style={styles.container} testID="avatar-view-root">
      <View
        style={styles.container}
        accessibilityElementsHidden={book}
        importantForAccessibility={book ? 'no-hide-descendants' : 'auto'}
      >
        <View style={[styles.safeAreaInset, { height: insets.top }]} />
        {/* Header */}
        <AvatarHeader
          onClose={handleClose}
          points={viewModel.totalPoint}
          onBook={() => {
            if (!viewModel.isLoading) setBook(true);
          }}
        />
        {/* Character Character Preview */}
        <View style={styles.previewGap} />
        <View style={styles.previewRow}>
          <View style={styles.previewSideMask} />
          <AvatarPreview
            equippedItems={viewModel.previewItems}
            hairColor={viewModel.pendingHairColor}
          />
          <View style={styles.previewSideMask} />
        </View>
        <CatalogPanel vm={viewModel} progress={progress} book={false} />
      </View>
      {book && (
        <Modal visible animationType="slide" onRequestClose={() => setBook(false)}>
          <View style={[styles.book, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <AvatarHeader book onClose={() => setBook(false)} points={viewModel.totalPoint} />
            <CatalogPanel vm={viewModel} progress={progress} book preferences={bookPreferences} />
          </View>
        </Modal>
      )}
      {viewModel.actionError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {viewModel.actionError}
        </Text>
      )}
      {/* Bottom Buttons */}
      {viewModel.hasChanges && (
        <BottomButtons
          hasChanges={viewModel.hasChanges}
          shouldShowPurchase={viewModel.shouldShowPurchaseButton}
          totalPurchasePrice={viewModel.totalPurchasePrice}
          paidTotal={viewModel.paidTotal}
          selectedItems={
            viewModel.shouldShowPurchaseButton ? viewModel.itemsToPurchase : viewModel.changedItems
          }
          hairColor={viewModel.pendingHairColor}
          onSelectItem={(item) => {
            viewModel.selectCategory(
              viewModel.categories.findIndex((category) => category.type === item.itemType.id),
            );
          }}
          onCancel={cancelChanges}
          onConfirm={viewModel.confirmChanges}
          isLoading={viewModel.isLoading}
        />
      )}
      <View style={[styles.safeAreaInset, { height: insets.bottom }]} />

      <DiscardChangesModal
        visible={discardRequest !== null}
        onContinue={() => setDiscardRequest(null)}
        onDiscard={handleDiscard}
      />

      {/* Purchase Modal */}
      <PurchaseModal
        visible={viewModel.showPurchaseModal}
        items={viewModel.itemsToPurchase}
        hairColor={viewModel.pendingHairColor}
        totalPrice={viewModel.totalPurchasePrice}
        paidTotal={viewModel.paidTotal}
        paidBalance={viewModel.paidBalance}
        retryBalance={viewModel.retryBalance}
        paidItemIds={viewModel.paidItemIds}
        canConfirm={viewModel.canConfirmPurchase}
        onSelectPayment={viewModel.selectPayment}
        currentPoints={viewModel.totalPoint}
        remainingPoints={viewModel.remainingPoints}
        onConfirm={viewModel.confirmPurchase}
        onCancel={() => {
          if (!viewModel.isLoading) viewModel.setShowPurchaseModal(false);
        }}
        isLoading={viewModel.isLoading}
      />

      {/* Insufficient Points Alert */}
      {viewModel.showInsufficientPointsAlert && (
        <InsufficientPointsAlert onClose={() => viewModel.setShowInsufficientPointsAlert(false)} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  book: { flex: 1, backgroundColor: GREY[50] },
  error: {
    color: RED[300],
    backgroundColor: GREY[50],
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  safeAreaInset: {
    backgroundColor: GREY[50],
  },
  previewGap: { height: UI.gap, backgroundColor: UI.background },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: CHARACTER_PREVIEW.HEIGHT,
    backgroundColor: 'transparent',
  },
  previewSideMask: {
    width: 20,
    backgroundColor: GREY[50],
  },
});
